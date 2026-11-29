import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import {
  Assignment,
  Brand,
  Conflict,
  Employee,
  Holiday,
  Leave,
  Process,
  Roster,
  RosterAuditLog,
  User,
  WorkingRule,
} from '../src/models/index.js';
import { signAccessToken } from '../src/services/authService.js';
import {
  LEAVE_STATUSES,
  LEAVE_TYPES,
  ROLES,
  ROSTER_ENTRY_STATUSES,
  ROSTER_STATUSES,
} from '../src/utils/constants.js';

const oid = () => new mongoose.Types.ObjectId();

function mockChain(result) {
  const chain = {
    select: () => chain,
    populate: () => chain,
    sort: () => chain,
    limit: () => chain,
    lean: () => Promise.resolve(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

describe('Change Management, Targeted Revalidation & Audit Logs', () => {
  const adminId = oid();
  const empUserId = oid();
  const rosterId = oid();
  const rahulId = oid();
  const backupId = oid();
  const busyEmpId = oid();
  const brandId = oid();
  const otherBrandId = oid();
  const csId = oid();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /revalidation-plan suggests conflict-free qualified backups and excludes overlapping busy staff', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );

    const flaggedEntryId = oid();
    vi.spyOn(Roster, 'findById').mockReturnValue(
      mockChain({
        _id: rosterId,
        month: 12,
        year: 2025,
        status: ROSTER_STATUSES.NEEDS_REVALIDATION,
        entries: [
          {
            _id: flaggedEntryId,
            employeeId: { _id: rahulId, fullName: 'Rahul Sharma', employeeCode: 'EMP001' },
            date: new Date('2025-12-15T00:00:00.000Z'),
            brandId: { _id: brandId, brandName: 'Nike', brandCode: 'NIKE' },
            processId: { _id: csId, processName: 'Customer Support', processCode: 'CS' },
            shift: { startTime: '09:00', endTime: '18:00' },
            status: ROSTER_ENTRY_STATUSES.WORKING,
            needsRevalidation: true,
          },
          // Busy employee already working 12:00-20:00 on Dec 15 (overlaps 09:00-18:00)
          {
            _id: oid(),
            employeeId: { _id: busyEmpId, fullName: 'Busy Staff', employeeCode: 'EMP002' },
            date: new Date('2025-12-15T00:00:00.000Z'),
            brandId: { _id: otherBrandId, brandName: 'Puma', brandCode: 'PUMA' },
            processId: { _id: csId, processName: 'Customer Support', processCode: 'CS' },
            shift: { startTime: '12:00', endTime: '20:00' },
            status: ROSTER_ENTRY_STATUSES.WORKING,
            needsRevalidation: false,
          },
        ],
      })
    );

    vi.spyOn(Employee, 'find').mockReturnValue(
      mockChain([
        { _id: rahulId, fullName: 'Rahul Sharma', employeeCode: 'EMP001', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
        { _id: busyEmpId, fullName: 'Busy Staff', employeeCode: 'EMP002', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
        { _id: backupId, fullName: 'Kunal Backup', employeeCode: 'EMP030', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
      ])
    );
    vi.spyOn(Process, 'find').mockReturnValue(
      mockChain([{ _id: csId, processName: 'Customer Support', processCode: 'CS', isActive: true }])
    );
    vi.spyOn(WorkingRule, 'find').mockReturnValue(
      mockChain([
        {
          _id: oid(),
          brandId,
          processId: csId,
          operatingPattern: 'EVERY_DAY',
          workingDays: [0, 1, 2, 3, 4, 5, 6],
          includeSundays: true,
          includePublicHolidays: true,
          minimumStaffRequired: 1,
          shiftStartTime: '09:00',
          shiftEndTime: '18:00',
          effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
          isActive: true,
        },
      ])
    );
    vi.spyOn(Assignment, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Leave, 'find').mockReturnValue(
      mockChain([
        {
          employeeId: rahulId,
          leaveType: LEAVE_TYPES.PLANNED_LEAVE,
          startDate: new Date('2025-12-15T00:00:00.000Z'),
          endDate: new Date('2025-12-15T00:00:00.000Z'),
          status: LEAVE_STATUSES.APPROVED,
        },
      ])
    );
    vi.spyOn(Holiday, 'find').mockReturnValue(mockChain([]));

    const res = await request(app)
      .get(`/api/rosters/${rosterId}/revalidation-plan`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.impactedItems).toHaveLength(1);
    const backups = res.body.data.impactedItems[0].suggestedBackups;
    expect(backups.map((b) => String(b._id))).toEqual([String(backupId)]);
  });

  it('POST /revalidate-affected converts Rahul to LEAVE, assigns backup, and preserves unrelated entries', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );

    const flaggedEntryId = oid();
    const unrelatedEntryId = oid();

    const targetEntryObj = {
      _id: flaggedEntryId,
      employeeId: rahulId,
      date: new Date('2025-12-15T00:00:00.000Z'),
      brandId,
      processId: csId,
      shift: { startTime: '09:00', endTime: '18:00' },
      status: ROSTER_ENTRY_STATUSES.WORKING,
      needsRevalidation: true,
      isManuallyEdited: false,
    };

    const unrelatedEntryObj = {
      _id: unrelatedEntryId,
      employeeId: rahulId,
      date: new Date('2025-12-16T00:00:00.000Z'),
      brandId,
      processId: csId,
      shift: { startTime: '09:00', endTime: '18:00' },
      status: ROSTER_ENTRY_STATUSES.WORKING,
      needsRevalidation: false,
      isManuallyEdited: false,
    };

    const entriesArr = [
      targetEntryObj,
      unrelatedEntryObj,
      {
        _id: oid(),
        employeeId: backupId,
        date: new Date('2025-12-15T00:00:00.000Z'),
        brandId: null,
        processId: null,
        shift: { startTime: '', endTime: '' },
        status: ROSTER_ENTRY_STATUSES.NOT_REQUIRED,
        needsRevalidation: false,
      },
    ];
    entriesArr.id = (id) => entriesArr.find((e) => String(e._id) === String(id)) || null;

    const rosterDoc = {
      _id: rosterId,
      month: 12,
      year: 2025,
      status: ROSTER_STATUSES.NEEDS_REVALIDATION,
      entries: entriesArr,
      summary: {},
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(Roster, 'findById').mockResolvedValue(rosterDoc);
    vi.spyOn(Employee, 'find').mockReturnValue(
      mockChain([
        { _id: rahulId, fullName: 'Rahul', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
        { _id: backupId, fullName: 'Kunal', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
      ])
    );
    vi.spyOn(Brand, 'find').mockReturnValue(
      mockChain([{ _id: brandId, brandName: 'Nike', isActive: true }])
    );
    vi.spyOn(Process, 'find').mockReturnValue(
      mockChain([{ _id: csId, processName: 'CS', processCode: 'CS', isActive: true }])
    );
    vi.spyOn(WorkingRule, 'find').mockReturnValue(
      mockChain([
        {
          _id: oid(),
          brandId,
          processId: csId,
          operatingPattern: 'CUSTOM',
          workingDays: [1, 2],
          includeSundays: false,
          includePublicHolidays: false,
          minimumStaffRequired: 1,
          shiftStartTime: '09:00',
          shiftEndTime: '18:00',
          effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
          isActive: true,
        },
      ])
    );
    vi.spyOn(Assignment, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Leave, 'find').mockReturnValue(
      mockChain([
        {
          employeeId: rahulId,
          leaveType: LEAVE_TYPES.PLANNED_LEAVE,
          startDate: new Date('2025-12-15T00:00:00.000Z'),
          endDate: new Date('2025-12-15T00:00:00.000Z'),
          status: LEAVE_STATUSES.APPROVED,
        },
      ])
    );
    vi.spyOn(Holiday, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Conflict, 'updateMany').mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(Conflict, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Conflict, 'deleteMany').mockResolvedValue({ deletedCount: 0 });
    vi.spyOn(Conflict, 'insertMany').mockImplementation(async (docs) => docs);
    vi.spyOn(RosterAuditLog, 'create').mockResolvedValue({ _id: oid() });

    const res = await request(app)
      .post(`/api/rosters/${rosterId}/revalidate-affected`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entryId: String(flaggedEntryId),
        autoAssignBestBackup: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.convertedStatus).toBe(ROSTER_ENTRY_STATUSES.LEAVE);
    expect(res.body.data.replacementAssigned).toBe(true);
    expect(String(res.body.data.replacementEmployeeId)).toBe(String(backupId));
    expect(targetEntryObj.status).toBe(ROSTER_ENTRY_STATUSES.LEAVE);
    expect(targetEntryObj.needsRevalidation).toBe(false);
    // Unrelated Dec 16 entry remains completely intact
    expect(unrelatedEntryObj.status).toBe(ROSTER_ENTRY_STATUSES.WORKING);
    expect(rosterDoc.status).toBe(ROSTER_STATUSES.DRAFT);
  });

  it('blocks EMPLOYEE from GET /audit-logs (403) and protects PUBLISHED roster from silent revalidation (409)', async () => {
    const empToken = signAccessToken({ _id: empUserId, role: ROLES.EMPLOYEE });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: empUserId, role: ROLES.EMPLOYEE, isActive: true })
    );
    const forbiddenRes = await request(app)
      .get(`/api/rosters/${rosterId}/audit-logs`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(forbiddenRes.status).toBe(403);

    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    vi.spyOn(Roster, 'findById').mockResolvedValue({
      _id: rosterId,
      status: ROSTER_STATUSES.PUBLISHED,
    });

    const pubBlocked = await request(app)
      .post(`/api/rosters/${rosterId}/revalidate-affected`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entryId: String(oid()) });
    expect(pubBlocked.status).toBe(409);
  });
});
