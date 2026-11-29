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
  CONFLICT_TYPES,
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
    lean: () => Promise.resolve(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

describe('Manual Roster Entry Editing & Targeted Validation Preview', () => {
  const adminId = oid();
  const podLeadId = oid();
  const rosterId = oid();
  const empId = oid();
  const brandId = oid();
  const processId = oid();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setupValidationMocks({ rosterStatus = ROSTER_STATUSES.DRAFT, initialEntries = [] } = {}) {
    const rosterDoc = {
      _id: rosterId,
      month: 12,
      year: 2025,
      status: rosterStatus,
      entries: initialEntries,
      summary: {},
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(Roster, 'findById').mockResolvedValue(rosterDoc);
    vi.spyOn(Employee, 'find').mockReturnValue(
      mockChain([
        {
          _id: empId,
          fullName: 'Kunal Backup',
          employeeCode: 'EMP030',
          skills: ['CS'],
          defaultWeeklyOffs: [0],
          isActive: true,
        },
      ])
    );
    vi.spyOn(Brand, 'find').mockReturnValue(
      mockChain([{ _id: brandId, brandName: 'Nike', isActive: true }])
    );
    vi.spyOn(Process, 'find').mockReturnValue(
      mockChain([{ _id: processId, processName: 'Customer Support', processCode: 'CS', isActive: true }])
    );
    vi.spyOn(WorkingRule, 'find').mockReturnValue(
      mockChain([
        {
          _id: oid(),
          brandId,
          processId,
          operatingPattern: 'CUSTOM',
          workingDays: [1], // Mondays in Dec 2025 (Dec 1, 8, 15, 22, 29)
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
    vi.spyOn(Leave, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Holiday, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Conflict, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Conflict, 'deleteMany').mockResolvedValue({ deletedCount: 0 });
    vi.spyOn(Conflict, 'insertMany').mockImplementation(async (docs) => docs);
    vi.spyOn(RosterAuditLog, 'create').mockResolvedValue({ _id: oid() });

    return rosterDoc;
  }

  it('blocks non-ADMIN from editing roster entries (403) and protects PUBLISHED rosters (409)', async () => {
    const leadToken = signAccessToken({ _id: podLeadId, role: ROLES.POD_LEAD });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: podLeadId, role: ROLES.POD_LEAD, isActive: true })
    );

    const leadRes = await request(app)
      .patch(`/api/rosters/${rosterId}/entries`)
      .set('Authorization', `Bearer ${leadToken}`)
      .send({
        employeeId: String(empId),
        date: '2025-12-15',
        status: ROSTER_ENTRY_STATUSES.WEEKLY_OFF,
      });
    expect(leadRes.status).toBe(403);

    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    setupValidationMocks({ rosterStatus: ROSTER_STATUSES.PUBLISHED });

    const pubRes = await request(app)
      .patch(`/api/rosters/${rosterId}/entries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: String(empId),
        date: '2025-12-15',
        status: ROSTER_ENTRY_STATUSES.WEEKLY_OFF,
      });
    expect(pubRes.status).toBe(409);
  });

  it('POST /entries/preview simulates assigning backup and shows resolved conflict without mutating DB', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );

    const rosterDoc = setupValidationMocks({
      initialEntries: [
        {
          _id: oid(),
          employeeId: empId,
          date: new Date('2025-12-15T00:00:00.000Z'),
          brandId: null,
          processId: null,
          shift: { startTime: '', endTime: '' },
          status: ROSTER_ENTRY_STATUSES.NOT_REQUIRED,
        },
      ],
    });

    const previewRes = await request(app)
      .post(`/api/rosters/${rosterId}/entries/preview`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: String(empId),
        date: '2025-12-15',
        status: ROSTER_ENTRY_STATUSES.WORKING,
        brandId: String(brandId),
        processId: String(processId),
        shift: { startTime: '09:00', endTime: '18:00' },
      });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.committed).toBe(false);
    expect(rosterDoc.save).not.toHaveBeenCalled();

    const { impact } = previewRes.body.data;
    expect(impact.affectedBrandCoverage[0]).toMatchObject({
      brandName: 'Nike',
      processName: 'Customer Support',
      required: 1,
      assigned: 1,
      isMet: true,
    });
    expect(impact.resolvedConflicts.some((c) => c.conflictType === CONFLICT_TYPES.NO_COVERAGE)).toBe(true);
  });

  it('PATCH /entries commits manual edit, sets isManuallyEdited, and logs MANUAL_EDIT', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );

    const rosterDoc = setupValidationMocks({
      initialEntries: [
        {
          _id: oid(),
          employeeId: empId,
          date: new Date('2025-12-15T00:00:00.000Z'),
          brandId: null,
          processId: null,
          shift: { startTime: '', endTime: '' },
          status: ROSTER_ENTRY_STATUSES.NOT_REQUIRED,
        },
      ],
    });

    const commitRes = await request(app)
      .patch(`/api/rosters/${rosterId}/entries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: String(empId),
        date: '2025-12-15',
        status: ROSTER_ENTRY_STATUSES.WORKING,
        brandId: String(brandId),
        processId: String(processId),
        shift: { startTime: '09:00', endTime: '18:00' },
        reason: 'Manual backfill for Nike CS',
      });

    expect(commitRes.status).toBe(200);
    expect(commitRes.body.data.committed).toBe(true);
    expect(rosterDoc.save).toHaveBeenCalledTimes(1);
    expect(rosterDoc.entries[0].isManuallyEdited).toBe(true);
    expect(rosterDoc.entries[0].status).toBe(ROSTER_ENTRY_STATUSES.WORKING);
    expect(RosterAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'MANUAL_EDIT',
        reason: 'Manual backfill for Nike CS',
      })
    );
  });
});
