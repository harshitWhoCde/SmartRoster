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
  CONFLICT_RESOLUTION_STATUSES,
  CONFLICT_SEVERITIES,
  CONFLICT_TYPES,
  ROLES,
  ROSTER_STATUSES,
} from '../src/utils/constants.js';

const oid = () => new mongoose.Types.ObjectId();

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

describe('Conflict Management & Publish Gate APIs', () => {
  const adminId = oid();
  const podLeadId = oid();
  const rosterId = oid();
  const brandId = oid();
  const processId = oid();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks POD_LEAD from OVERRIDDEN (403) and requires override reason (400)', async () => {
    const leadToken = signAccessToken({ _id: podLeadId, role: ROLES.POD_LEAD });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: podLeadId, role: ROLES.POD_LEAD, isActive: true })
    );

    const conflictId = oid();
    const leadOverride = await request(app)
      .patch(`/api/conflicts/${conflictId}/resolve`)
      .set('Authorization', `Bearer ${leadToken}`)
      .send({
        resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN,
        resolutionNote: 'Trying to override without Admin role',
      });
    expect(leadOverride.status).toBe(403);

    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    const badReason = await request(app)
      .patch(`/api/conflicts/${conflictId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN,
        resolutionNote: 'no',
      });
    expect(badReason.status).toBe(400);
  });

  it('ADMIN resolves/overrides conflict, updates openConflictsCount, and writes RosterAuditLog', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );

    const conflictId = oid();
    const conflictDoc = {
      _id: conflictId,
      rosterId,
      date: new Date('2025-12-15T00:00:00.000Z'),
      resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(Conflict, 'findById')
      .mockResolvedValueOnce(conflictDoc)
      .mockReturnValueOnce(
        mockChain({
          _id: conflictId,
          resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN,
          resolutionNote: 'Approved client holiday coverage exception',
        })
      );
    vi.spyOn(Conflict, 'countDocuments').mockResolvedValue(0);
    const rosterUpdateSpy = vi
      .spyOn(Roster, 'findByIdAndUpdate')
      .mockResolvedValue({ _id: rosterId });
    const auditSpy = vi
      .spyOn(RosterAuditLog, 'create')
      .mockResolvedValue({ _id: oid() });

    const res = await request(app)
      .patch(`/api/conflicts/${conflictId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN,
        resolutionNote: 'Approved client holiday coverage exception',
      });

    expect(res.status).toBe(200);
    expect(conflictDoc.resolutionStatus).toBe(CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN);
    expect(rosterUpdateSpy).toHaveBeenCalledWith(rosterId, {
      'summary.openConflictsCount': 0,
    });
    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CONFLICT_OVERRIDE' })
    );
  });

  it('POST /api/rosters/:id/publish blocks unresolved NO_COVERAGE (409) and allows publish when OVERRIDDEN', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );

    const rosterDoc = {
      _id: rosterId,
      month: 12,
      year: 2025,
      status: ROSTER_STATUSES.DRAFT,
      entries: [],
      summary: {},
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(Roster, 'findById').mockResolvedValue(rosterDoc);
    vi.spyOn(Employee, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Brand, 'find').mockReturnValue(
      mockChain([{ _id: brandId, brandName: 'Nike', isActive: true }])
    );
    vi.spyOn(Process, 'find').mockReturnValue(
      mockChain([{ _id: processId, processName: 'CS', processCode: 'CS', isActive: true }])
    );
    vi.spyOn(WorkingRule, 'find').mockReturnValue(
      mockChain([
        {
          _id: oid(),
          brandId,
          processId,
          operatingPattern: 'CUSTOM',
          workingDays: [1],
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
    vi.spyOn(Conflict, 'deleteMany').mockResolvedValue({ deletedCount: 0 });
    vi.spyOn(RosterAuditLog, 'create').mockResolvedValue({ _id: oid() });

    // Case A: OPEN conflicts -> 409 blocked
    vi.spyOn(Conflict, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Conflict, 'insertMany').mockImplementation(async (docs) => docs);

    const blockedRes = await request(app)
      .post(`/api/rosters/${rosterId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(blockedRes.status).toBe(409);
    expect(blockedRes.body.message).toContain('Cannot publish roster');

    // Case B: All Monday Dec 2025 NO_COVERAGE conflicts explicitly OVERRIDDEN -> 200 published
    const mondayDates = ['2025-12-01', '2025-12-08', '2025-12-15', '2025-12-22', '2025-12-29'];
    vi.spyOn(Conflict, 'find').mockReturnValue(
      mockChain(
        mondayDates.map((d) => ({
          conflictType: CONFLICT_TYPES.NO_COVERAGE,
          severity: CONFLICT_SEVERITIES.CRITICAL,
          date: new Date(`${d}T00:00:00.000Z`),
          brandId,
          processId,
          employeeId: null,
          resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN,
          resolutionNote: 'Client approved temporary gap',
        }))
      )
    );
    vi.spyOn(Roster, 'findByIdAndUpdate').mockReturnValue(
      mockChain({
        _id: rosterId,
        status: ROSTER_STATUSES.PUBLISHED,
        publishedAt: new Date(),
        summary: { coveragePercentage: 0 },
      })
    );

    const publishedRes = await request(app)
      .post(`/api/rosters/${rosterId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(publishedRes.status).toBe(200);
    expect(publishedRes.body.data.roster.status).toBe(ROSTER_STATUSES.PUBLISHED);
  });
});
