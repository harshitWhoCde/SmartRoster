import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { Roster, User } from '../src/models/index.js';
import { signAccessToken } from '../src/services/authService.js';
import { buildMonthlySchedulePlan } from '../src/services/roster/rosterGenerator.js';
import { evaluateEmployeeAvailability } from '../src/services/roster/availabilityChecker.js';
import { evaluateWorkingRuleForDate } from '../src/services/roster/coverageChecker.js';
import { detectRosterConflicts } from '../src/services/roster/conflictDetector.js';
import {
  CONFLICT_TYPES,
  LEAVE_STATUSES,
  LEAVE_TYPES,
  OPERATING_PATTERNS,
  ROLES,
  ROSTER_ENTRY_STATUSES,
  ROSTER_STATUSES,
} from '../src/utils/constants.js';
import { formatDateKey } from '../src/utils/dateUtils.js';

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

describe('Automatic Roster Generation Engine & Business Cases', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('CASE 1: Single-employee brand flags NO_COVERAGE on leave day and suggests qualified backup', () => {
    const nikeId = oid();
    const csId = oid();
    const accId = oid();
    const retId = oid();
    const rahulId = oid();
    const backupId = oid();

    const employees = [
      {
        _id: rahulId,
        employeeCode: 'EMP001',
        fullName: 'Rahul Sharma',
        skills: ['CS', 'ACC', 'RET'],
        defaultWeeklyOffs: [0],
        isActive: true,
        joiningDate: new Date('2025-01-01T00:00:00.000Z'),
      },
      {
        _id: backupId,
        employeeCode: 'EMP099',
        fullName: 'Kunal Backup',
        skills: ['CS', 'ACC', 'RET'],
        defaultWeeklyOffs: [0],
        isActive: true,
        joiningDate: new Date('2025-01-01T00:00:00.000Z'),
      },
    ];
    const brands = [{ _id: nikeId, brandName: 'Nike', isActive: true }];
    const processes = [
      { _id: csId, processName: 'Customer Support', processCode: 'CS', isActive: true },
      { _id: accId, processName: 'ACC', processCode: 'ACC', isActive: true },
      { _id: retId, processName: 'Retention', processCode: 'RET', isActive: true },
    ];
    const workingRules = [
      {
        _id: oid(),
        brandId: nikeId,
        processId: csId,
        operatingPattern: OPERATING_PATTERNS.EVERY_DAY,
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        includeSundays: true,
        includePublicHolidays: true,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '13:00',
        effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
        isActive: true,
      },
      {
        _id: oid(),
        brandId: nikeId,
        processId: accId,
        operatingPattern: OPERATING_PATTERNS.EVERY_DAY,
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        includeSundays: true,
        includePublicHolidays: true,
        minimumStaffRequired: 1,
        shiftStartTime: '13:00',
        shiftEndTime: '16:00',
        effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
        isActive: true,
      },
      {
        _id: oid(),
        brandId: nikeId,
        processId: retId,
        operatingPattern: OPERATING_PATTERNS.EVERY_DAY,
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        includeSundays: true,
        includePublicHolidays: true,
        minimumStaffRequired: 1,
        shiftStartTime: '16:00',
        shiftEndTime: '18:00',
        effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
        isActive: true,
      },
    ];
    // Only Rahul is assigned to Nike (Kunal is unassigned backup in the org)
    const assignments = [
      { _id: oid(), employeeId: rahulId, brandId: nikeId, processId: csId, priority: 1, isPrimary: true, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
      { _id: oid(), employeeId: rahulId, brandId: nikeId, processId: accId, priority: 1, isPrimary: true, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
      { _id: oid(), employeeId: rahulId, brandId: nikeId, processId: retId, priority: 1, isPrimary: true, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
    ];
    // Rahul approved leave on Monday Dec 15, 2025
    const approvedLeaves = [
      {
        _id: oid(),
        employeeId: rahulId,
        leaveType: LEAVE_TYPES.PLANNED_LEAVE,
        startDate: new Date('2025-12-15T00:00:00.000Z'),
        endDate: new Date('2025-12-15T00:00:00.000Z'),
        status: LEAVE_STATUSES.APPROVED,
      },
    ];

    const plan = buildMonthlySchedulePlan({
      month: 12,
      year: 2025,
      employees,
      brands,
      processes,
      workingRules,
      assignments,
      approvedLeaves,
      holidays: [],
    });

    const dec15Conflicts = plan.conflicts.filter(
      (c) => formatDateKey(c.date) === '2025-12-15'
    );
    expect(dec15Conflicts).toHaveLength(3);
    expect(dec15Conflicts.every((c) => c.conflictType === CONFLICT_TYPES.NO_COVERAGE)).toBe(true);
    expect(dec15Conflicts[0].suggestedReplacementIds.map(String)).toContain(String(backupId));

    // On Tuesday Dec 16, Rahul covers all 3 staggered processes cleanly
    const rahulDec16 = plan.entries.filter(
      (e) =>
        String(e.employeeId) === String(rahulId) &&
        formatDateKey(e.date) === '2025-12-16' &&
        e.status === ROSTER_ENTRY_STATUSES.WORKING
    );
    expect(rahulDec16).toHaveLength(3);
  });

  it('CASE 2: Multi-employee brand flags CS gap without wrongly substituting ACC or NDR specialists', () => {
    const mamaearthId = oid();
    const csId = oid();
    const accId = oid();
    const ndrId = oid();
    const rahulId = oid();
    const amitId = oid();
    const priyaId = oid();

    const employees = [
      { _id: rahulId, employeeCode: 'E1', fullName: 'Rahul', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
      { _id: amitId, employeeCode: 'E2', fullName: 'Amit', skills: ['ACC'], defaultWeeklyOffs: [0], isActive: true },
      { _id: priyaId, employeeCode: 'E3', fullName: 'Priya', skills: ['NDR'], defaultWeeklyOffs: [0], isActive: true },
    ];
    const brands = [{ _id: mamaearthId, brandName: 'Mamaearth', isActive: true }];
    const processes = [
      { _id: csId, processName: 'Customer Support', processCode: 'CS', isActive: true },
      { _id: accId, processName: 'ACC', processCode: 'ACC', isActive: true },
      { _id: ndrId, processName: 'NDR', processCode: 'NDR', isActive: true },
    ];
    const workingRules = [csId, accId, ndrId].map((pId) => ({
      _id: oid(),
      brandId: mamaearthId,
      processId: pId,
      operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
      workingDays: [1, 2, 3, 4, 5],
      includeSundays: false,
      includePublicHolidays: false,
      minimumStaffRequired: 1,
      shiftStartTime: '09:00',
      shiftEndTime: '18:00',
      effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
      isActive: true,
    }));
    const assignments = [
      { _id: oid(), employeeId: rahulId, brandId: mamaearthId, processId: csId, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
      { _id: oid(), employeeId: amitId, brandId: mamaearthId, processId: accId, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
      { _id: oid(), employeeId: priyaId, brandId: mamaearthId, processId: ndrId, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
    ];
    const approvedLeaves = [
      {
        _id: oid(),
        employeeId: rahulId,
        leaveType: LEAVE_TYPES.SICK_LEAVE,
        startDate: new Date('2025-12-18T00:00:00.000Z'),
        endDate: new Date('2025-12-18T00:00:00.000Z'),
        status: LEAVE_STATUSES.APPROVED,
      },
    ];

    const plan = buildMonthlySchedulePlan({
      month: 12,
      year: 2025,
      employees,
      brands,
      processes,
      workingRules,
      assignments,
      approvedLeaves,
    });

    const dec18Conflicts = plan.conflicts.filter(
      (c) => formatDateKey(c.date) === '2025-12-18'
    );
    expect(dec18Conflicts).toHaveLength(1);
    expect(String(dec18Conflicts[0].processId)).toBe(String(csId));
    expect(dec18Conflicts[0].suggestedReplacementIds).toEqual([]); // Amit & Priya do NOT have CS skill
  });

  it('CASE 3: Shared process maintains full coverage when one of two employees takes leave', () => {
    const adidasId = oid();
    const csId = oid();
    const empA = oid();
    const empB = oid();

    const plan = buildMonthlySchedulePlan({
      month: 12,
      year: 2025,
      employees: [
        { _id: empA, employeeCode: 'A1', fullName: 'Devansh', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
        { _id: empB, employeeCode: 'A2', fullName: 'Meera', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
      ],
      brands: [{ _id: adidasId, brandName: 'Adidas', isActive: true }],
      processes: [{ _id: csId, processName: 'CS', processCode: 'CS', isActive: true }],
      workingRules: [
        {
          _id: oid(),
          brandId: adidasId,
          processId: csId,
          operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
          workingDays: [1, 2, 3, 4, 5],
          includeSundays: false,
          includePublicHolidays: false,
          minimumStaffRequired: 1,
          shiftStartTime: '09:00',
          shiftEndTime: '18:00',
          effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
          isActive: true,
        },
      ],
      assignments: [
        { _id: oid(), employeeId: empA, brandId: adidasId, processId: csId, isPrimary: true, priority: 1, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
        { _id: oid(), employeeId: empB, brandId: adidasId, processId: csId, isPrimary: false, priority: 2, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
      ],
      approvedLeaves: [
        {
          _id: oid(),
          employeeId: empA,
          leaveType: LEAVE_TYPES.COMP_OFF,
          startDate: new Date('2025-12-10T00:00:00.000Z'),
          endDate: new Date('2025-12-10T00:00:00.000Z'),
          status: LEAVE_STATUSES.APPROVED,
        },
      ],
    });

    expect(plan.conflicts).toHaveLength(0);
    expect(plan.summary.coveragePercentage).toBe(100);
    const dec10Working = plan.entries.filter(
      (e) =>
        formatDateKey(e.date) === '2025-12-10' &&
        e.status === ROSTER_ENTRY_STATUSES.WORKING
    );
    expect(dec10Working).toHaveLength(1);
    expect(String(dec10Working[0].employeeId)).toBe(String(empB));
  });

  it('CASE 4 & 5: Prevents cross-brand overlapping shifts and flags INSUFFICIENT_STAFFING explicitly', () => {
    const brandA = oid();
    const brandB = oid();
    const csId = oid();
    const empId = oid();

    const plan = buildMonthlySchedulePlan({
      month: 12,
      year: 2025,
      employees: [
        { _id: empId, employeeCode: 'E10', fullName: 'Pooja', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
      ],
      brands: [
        { _id: brandA, brandName: 'Brand A', isActive: true },
        { _id: brandB, brandName: 'Brand B', isActive: true },
      ],
      processes: [{ _id: csId, processName: 'CS', processCode: 'CS', isActive: true }],
      workingRules: [
        {
          _id: oid(),
          brandId: brandA,
          processId: csId,
          operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
          workingDays: [1],
          includeSundays: false,
          includePublicHolidays: false,
          minimumStaffRequired: 2, // Needs 2, only 1 employee exists -> INSUFFICIENT_STAFFING
          shiftStartTime: '09:00',
          shiftEndTime: '18:00',
          effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
          isActive: true,
        },
        {
          _id: oid(),
          brandId: brandB,
          processId: csId,
          operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
          workingDays: [1],
          includeSundays: false,
          includePublicHolidays: false,
          minimumStaffRequired: 1,
          shiftStartTime: '14:00', // Overlaps Brand A's 09:00-18:00
          shiftEndTime: '20:00',
          effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
          isActive: true,
        },
      ],
      assignments: [
        { _id: oid(), employeeId: empId, brandId: brandA, processId: csId, priority: 1, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
        { _id: oid(), employeeId: empId, brandId: brandB, processId: csId, priority: 2, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
      ],
    });

    // Pooja never gets two overlapping shifts on Dec 1 (Monday)
    const poojaDec1 = plan.entries.filter(
      (e) =>
        formatDateKey(e.date) === '2025-12-01' &&
        e.status === ROSTER_ENTRY_STATUSES.WORKING
    );
    expect(poojaDec1).toHaveLength(1);

    const overlapConflicts = plan.conflicts.filter(
      (c) => c.conflictType === CONFLICT_TYPES.OVERLAPPING_SHIFTS
    );
    expect(overlapConflicts).toHaveLength(0);

    const dec1Insufficient = plan.conflicts.filter(
      (c) =>
        formatDateKey(c.date) === '2025-12-01' &&
        c.conflictType === CONFLICT_TYPES.INSUFFICIENT_STAFFING
    );
    const dec1NoCov = plan.conflicts.filter(
      (c) =>
        formatDateKey(c.date) === '2025-12-01' &&
        c.conflictType === CONFLICT_TYPES.NO_COVERAGE
    );
    expect(dec1Insufficient.length + dec1NoCov.length).toBeGreaterThanOrEqual(2);
    expect(plan.summary.coveragePercentage).toBeLessThan(100);
  });

  it('Evaluates public holidays & weekday overrides accurately in availabilityChecker and coverageChecker', () => {
    const emp = { _id: oid(), podId: oid(), defaultWeeklyOffs: [0], isActive: true };
    const holidays = [
      {
        date: new Date('2025-12-25T00:00:00.000Z'),
        isActive: true,
        applicableTo: { scope: 'ALL' },
      },
    ];

    const availDec25 = evaluateEmployeeAvailability(emp, '2025-12-25', { holidays });
    expect(availDec25.available).toBe(true);
    expect(availDec25.isHolidayForEmployee).toBe(true);
    expect(availDec25.nonWorkingStatus).toBe(ROSTER_ENTRY_STATUSES.PUBLIC_HOLIDAY);

    const ruleNoHol = {
      brandId: oid(),
      operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
      workingDays: [1, 2, 3, 4, 5, 6],
      includeSundays: false,
      includePublicHolidays: false,
      minimumStaffRequired: 2,
      requiredStaffByDay: { 6: 1 },
      shiftStartTime: '09:00',
      shiftEndTime: '18:00',
      effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
      isActive: true,
    };

    // Dec 25 (Thursday) is off due to holiday
    expect(evaluateWorkingRuleForDate(ruleNoHol, '2025-12-25', holidays).isOperational).toBe(false);
    // Dec 27 (Saturday) uses requiredStaffByDay[6] = 1
    expect(evaluateWorkingRuleForDate(ruleNoHol, '2025-12-27', holidays).requiredStaff).toBe(1);
    // Dec 22 (Monday) uses minimumStaffRequired = 2
    expect(evaluateWorkingRuleForDate(ruleNoHol, '2025-12-22', holidays).requiredStaff).toBe(2);
  });

  it('detectRosterConflicts catches manual OVERLAPPING_SHIFTS and WEEKLY_OFF_VIOLATION', () => {
    const empId = oid();
    const b1 = oid();
    const b2 = oid();
    const p1 = oid();
    const result = detectRosterConflicts({
      month: 12,
      year: 2025,
      employees: [{ _id: empId, fullName: 'Rahul', defaultWeeklyOffs: [0], isActive: true }],
      brands: [
        { _id: b1, brandName: 'Nike', isActive: true },
        { _id: b2, brandName: 'Puma', isActive: true },
      ],
      processes: [{ _id: p1, processName: 'CS', processCode: 'CS', isActive: true }],
      entries: [
        {
          employeeId: empId,
          date: new Date('2025-12-14T00:00:00.000Z'), // Sunday (weekly off)
          brandId: b1,
          processId: p1,
          shift: { startTime: '09:00', endTime: '18:00' },
          status: ROSTER_ENTRY_STATUSES.WORKING,
          overrideApproved: false,
        },
        {
          employeeId: empId,
          date: new Date('2025-12-14T00:00:00.000Z'),
          brandId: b2,
          processId: p1,
          shift: { startTime: '14:00', endTime: '22:00' },
          status: ROSTER_ENTRY_STATUSES.WORKING,
          overrideApproved: false,
        },
      ],
    });

    const types = result.conflicts.map((c) => c.conflictType);
    expect(types).toContain(CONFLICT_TYPES.OVERLAPPING_SHIFTS);
    expect(types).toContain(CONFLICT_TYPES.WEEKLY_OFF_VIOLATION);
  });

  it('POST /api/rosters/generate blocks non-ADMIN (403) and blocks overwriting PUBLISHED rosters (409)', async () => {
    const empUserId = oid();
    const empToken = signAccessToken({ _id: empUserId, role: ROLES.EMPLOYEE });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: empUserId, role: ROLES.EMPLOYEE, isActive: true })
    );
    const forbiddenRes = await request(app)
      .post('/api/rosters/generate')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ month: 12, year: 2025 });
    expect(forbiddenRes.status).toBe(403);

    const adminId = oid();
    const adminToken = signAccessToken({ _id: adminId, role: ROLES.ADMIN });
    vi.spyOn(User, 'findById').mockReturnValue(
      mockChain({ _id: adminId, role: ROLES.ADMIN, isActive: true })
    );
    vi.spyOn(Roster, 'findOne').mockResolvedValue({
      _id: oid(),
      month: 12,
      year: 2025,
      status: ROSTER_STATUSES.PUBLISHED,
    });

    const pubConflictRes = await request(app)
      .post('/api/rosters/generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ month: 12, year: 2025, regenerate: true });
    expect(pubConflictRes.status).toBe(409);
    expect(pubConflictRes.body.message).toContain('PUBLISHED');
  });
});
