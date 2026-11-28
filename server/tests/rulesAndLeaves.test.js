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
  OPERATING_PATTERNS,
  ROLES,
  ROSTER_ENTRY_STATUSES,
  ROSTER_STATUSES,
} from '../src/utils/constants.js';

function mockChain(result) {
  const chain = {
    select: () => chain,
    populate: () => chain,
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    lean: () => Promise.resolve(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

describe('Working Rules, Leaves & Holidays APIs', () => {
  const adminId = new mongoose.Types.ObjectId();
  const podLeadUserId = new mongoose.Types.ObjectId();
  const podLeadEmpId = new mongoose.Types.ObjectId();
  const empUserId = new mongoose.Types.ObjectId();
  const empId = new mongoose.Types.ObjectId();
  const podId = new mongoose.Types.ObjectId();
  const brandId = new mongoose.Types.ObjectId();
  const processId = new mongoose.Types.ObjectId();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prevents overlapping active WorkingRules for the same Brand and Process (409)', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    vi.spyOn(Brand, 'findById').mockReturnValue(
      mockChain({ _id: brandId, isActive: true })
    );
    vi.spyOn(Process, 'findById').mockReturnValue(
      mockChain({ _id: processId, isActive: true })
    );
    vi.spyOn(WorkingRule, 'find').mockReturnValue(
      mockChain([
        {
          _id: new mongoose.Types.ObjectId(),
          brandId,
          processId,
          effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
          effectiveTo: null,
          isActive: true,
        },
      ])
    );

    const res = await request(app)
      .post('/api/working-rules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        brandId: String(brandId),
        processId: String(processId),
        operatingPattern: OPERATING_PATTERNS.EVERY_DAY,
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        includeSundays: true,
        includePublicHolidays: true,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: '2025-12-10',
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('overlapping working rule');
  });

  it('always creates submitted leave requests as PENDING and blocks overlapping leaves', async () => {
    const empToken = signAccessToken({ _id: empUserId, role: ROLES.EMPLOYEE });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({
        _id: empUserId,
        role: ROLES.EMPLOYEE,
        isActive: true,
        employeeId: { _id: empId, podId },
      })
    );
    vi.spyOn(Employee, 'findById').mockReturnValue(
      mockChain({ _id: empId, isActive: true, podId })
    );
    vi.spyOn(Leave, 'find').mockReturnValue(mockChain([]));
    const leaveId = new mongoose.Types.ObjectId();
    const createSpy = vi.spyOn(Leave, 'create').mockResolvedValue({ _id: leaveId });
    vi.spyOn(Leave, 'findById').mockReturnValue(
      mockChain({ _id: leaveId, status: LEAVE_STATUSES.PENDING })
    );

    const res = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        leaveType: 'PLANNED_LEAVE',
        startDate: '2025-12-15',
        endDate: '2025-12-15',
        reason: 'Family event',
      });

    expect(res.status).toBe(201);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({ status: LEAVE_STATUSES.PENDING, employeeId: empId })
    );

    // Overlapping leave blocked
    vi.spyOn(Leave, 'find').mockReturnValue(
      mockChain([
        {
          startDate: new Date('2025-12-15T00:00:00.000Z'),
          endDate: new Date('2025-12-16T00:00:00.000Z'),
          status: LEAVE_STATUSES.PENDING,
        },
      ])
    );
    const overlapRes = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        leaveType: 'SICK_LEAVE',
        startDate: '2025-12-15',
        endDate: '2025-12-15',
        reason: 'Fever',
      });
    expect(overlapRes.status).toBe(409);
  });

  it('prevents Pod Lead from approving their own leave (403)', async () => {
    const leadToken = signAccessToken({ _id: podLeadUserId, role: ROLES.POD_LEAD });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({
        _id: podLeadUserId,
        role: ROLES.POD_LEAD,
        isActive: true,
        employeeId: { _id: podLeadEmpId, podId },
      })
    );

    const leaveId = new mongoose.Types.ObjectId();
    vi.spyOn(Leave, 'findById').mockReturnValue(
      mockChain({
        _id: leaveId,
        status: LEAVE_STATUSES.PENDING,
        employeeId: { _id: podLeadEmpId, podId },
      })
    );

    const res = await request(app)
      .patch(`/api/leaves/${leaveId}/review`)
      .set('Authorization', `Bearer ${leadToken}`)
      .send({ decision: 'APPROVED' });

    expect(res.status).toBe(403);
  });

  it('flags existing roster entries and creates LEAVE_CONFLICT on leave approval', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );

    const leaveId = new mongoose.Types.ObjectId();
    const rosterId = new mongoose.Types.ObjectId();
    const backupEmpId = new mongoose.Types.ObjectId();

    const leaveDoc = {
      _id: leaveId,
      employeeId: { _id: empId, fullName: 'Rahul', podId },
      leaveType: 'PLANNED_LEAVE',
      startDate: new Date('2025-12-15T00:00:00.000Z'),
      endDate: new Date('2025-12-15T00:00:00.000Z'),
      status: LEAVE_STATUSES.PENDING,
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(Leave, 'findById')
      .mockReturnValueOnce(mockChain(leaveDoc))
      .mockReturnValueOnce(mockChain({ ...leaveDoc, status: LEAVE_STATUSES.APPROVED }));

    const rosterDoc = {
      _id: rosterId,
      month: 12,
      year: 2025,
      status: ROSTER_STATUSES.DRAFT,
      summary: { openConflictsCount: 0 },
      entries: [
        {
          employeeId: empId,
          date: new Date('2025-12-15T00:00:00.000Z'),
          brandId,
          processId,
          status: ROSTER_ENTRY_STATUSES.WORKING,
          needsRevalidation: false,
        },
      ],
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(Roster, 'findOne').mockResolvedValue(rosterDoc);
    vi.spyOn(Assignment, 'find').mockReturnValue(
      mockChain([{ employeeId: backupEmpId }])
    );
    const conflictCreateSpy = vi
      .spyOn(Conflict, 'create')
      .mockResolvedValue({ _id: new mongoose.Types.ObjectId() });
    const auditCreateSpy = vi
      .spyOn(RosterAuditLog, 'create')
      .mockResolvedValue({ _id: new mongoose.Types.ObjectId() });

    const res = await request(app)
      .patch(`/api/leaves/${leaveId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', reviewComments: 'Approved with coverage check' });

    expect(res.status).toBe(200);
    expect(res.body.data.rosterImpact.hasImpact).toBe(true);
    expect(res.body.data.rosterImpact.affectedDates).toEqual(['2025-12-15']);
    expect(rosterDoc.entries[0].needsRevalidation).toBe(true);
    expect(rosterDoc.status).toBe(ROSTER_STATUSES.NEEDS_REVALIDATION);
    expect(conflictCreateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        conflictType: 'LEAVE_CONFLICT',
        severity: 'CRITICAL',
        suggestedReplacementIds: [backupEmpId],
      })
    );
    expect(auditCreateSpy).toHaveBeenCalledTimes(1);
  });

  it('allows EMPLOYEE to view holidays and blocks them from creating holidays (403)', async () => {
    const empToken = signAccessToken({ _id: empUserId, role: ROLES.EMPLOYEE });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: empUserId, role: ROLES.EMPLOYEE, isActive: true })
    );
    vi.spyOn(Holiday, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Holiday, 'countDocuments').mockResolvedValue(0);

    const listRes = await request(app)
      .get('/api/holidays')
      .set('Authorization', `Bearer ${empToken}`);
    expect(listRes.status).toBe(200);

    const createRes = await request(app)
      .post('/api/holidays')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ holidayName: 'Christmas', date: '2025-12-25' });
    expect(createRes.status).toBe(403);
  });
});
