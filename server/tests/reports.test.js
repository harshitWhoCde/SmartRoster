import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import {
  Brand,
  Conflict,
  Holiday,
  Pod,
  Process,
  Roster,
  User,
  WorkingRule,
} from '../src/models/index.js';
import { signAccessToken } from '../src/services/authService.js';
import { ROLES, ROSTER_ENTRY_STATUSES, ROSTER_STATUSES } from '../src/utils/constants.js';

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

describe('Analytics & Reports API', () => {
  const adminId = oid();
  const empUserId = oid();
  const podId = oid();
  const empId = oid();
  const brandId = oid();
  const processId = oid();
  const rosterId = oid();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setupReportMocks() {
    vi.spyOn(Roster, 'findOne').mockReturnValue(
      mockChain({
        _id: rosterId,
        month: 12,
        year: 2025,
        status: ROSTER_STATUSES.DRAFT,
        summary: { coveragePercentage: 100 },
        entries: [
          {
            employeeId: {
              _id: empId,
              fullName: 'Rahul Sharma',
              employeeCode: 'EMP001',
              podId,
            },
            date: new Date('2025-12-01T00:00:00.000Z'),
            brandId: { _id: brandId, brandName: 'Nike', brandCode: 'NIKE' },
            processId: { _id: processId, processName: 'Customer Support', processCode: 'CS' },
            status: ROSTER_ENTRY_STATUSES.WORKING,
          },
          {
            employeeId: {
              _id: empId,
              fullName: 'Rahul Sharma',
              employeeCode: 'EMP001',
              podId,
            },
            date: new Date('2025-12-07T00:00:00.000Z'),
            brandId: null,
            processId: null,
            status: ROSTER_ENTRY_STATUSES.WEEKLY_OFF,
          },
          {
            employeeId: {
              _id: empId,
              fullName: 'Rahul Sharma',
              employeeCode: 'EMP001',
              podId,
            },
            date: new Date('2025-12-15T00:00:00.000Z'),
            brandId: null,
            processId: null,
            status: ROSTER_ENTRY_STATUSES.LEAVE,
          },
        ],
      })
    );
    vi.spyOn(Pod, 'find').mockReturnValue(
      mockChain([{ _id: podId, podName: 'Pod Alpha', podCode: 'POD-A', isActive: true }])
    );
    vi.spyOn(Brand, 'find').mockReturnValue(
      mockChain([{ _id: brandId, brandName: 'Nike', brandCode: 'NIKE', isActive: true }])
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
          workingDays: [1], // Mondays in Dec 2025 (5 Mondays)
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
    vi.spyOn(Holiday, 'find').mockReturnValue(mockChain([]));
    vi.spyOn(Conflict, 'find').mockReturnValue(mockChain([]));
  }

  it('blocks EMPLOYEE from /api/reports/monthly (403)', async () => {
    const empToken = signAccessToken({ _id: empUserId, role: ROLES.EMPLOYEE });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: empUserId, role: ROLES.EMPLOYEE, isActive: true })
    );

    const res = await request(app)
      .get('/api/reports/monthly?month=12&year=2025')
      .set('Authorization', `Bearer ${empToken}`);
    expect(res.status).toBe(403);
  });

  it('computes employee, brand, process, and pod metrics from roster entries', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    setupReportMocks();

    const res = await request(app)
      .get('/api/reports/monthly?month=12&year=2025')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    const report = res.body.data;
    expect(report.hasRoster).toBe(true);
    expect(report.employeeMetrics[0]).toMatchObject({
      employeeCode: 'EMP001',
      workingDays: 1,
      weeklyOffDays: 1,
      leaveDays: 1,
      brandsCovered: ['Nike'],
    });
    expect(report.brandStaffing[0]).toMatchObject({
      brandCode: 'NIKE',
      totalAssignedShifts: 1,
      requiredSlots: 5,
      filledSlots: 1,
      coveragePercentage: 20,
    });
    expect(report.podWorkload[0]).toMatchObject({
      podName: 'Pod Alpha',
      workingShifts: 1,
      weeklyOffDays: 1,
      leaveDays: 1,
    });
  });

  it('exports valid CSV for employees and brands', async () => {
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    setupReportMocks();

    const empCsv = await request(app)
      .get('/api/reports/monthly/export?month=12&year=2025&type=employees')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(empCsv.status).toBe(200);
    expect(empCsv.headers['content-type']).toContain('text/csv');
    expect(empCsv.text).toContain('Employee Code,Full Name,Pod,Working Days');
    expect(empCsv.text).toContain('EMP001,Rahul Sharma,Pod Alpha,1,1,1,1');

    const brandCsv = await request(app)
      .get('/api/reports/monthly/export?month=12&year=2025&type=brands')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(brandCsv.status).toBe(200);
    expect(brandCsv.text).toContain('Brand Code,Brand Name,Unique Employees');
    expect(brandCsv.text).toContain('NIKE,Nike,1,1,5,1,20,0');
  });
});
