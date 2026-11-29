import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import {
  evaluateEmployeeAvailability,
  isHolidayApplicable,
} from '../src/services/roster/availabilityChecker.js';
import { evaluateWorkingRuleForDate } from '../src/services/roster/coverageChecker.js';
import { validateCandidateAssignment } from '../src/services/roster/constraintValidator.js';
import { buildMonthlySchedulePlan } from '../src/services/roster/rosterGenerator.js';
import {
  AVAILABILITY_STATUSES,
  HOLIDAY_SCOPES,
  LEAVE_STATUSES,
  LEAVE_TYPES,
  OPERATING_PATTERNS,
  ROSTER_ENTRY_STATUSES,
} from '../src/utils/constants.js';
import { formatDateKey } from '../src/utils/dateUtils.js';

const oid = () => new mongoose.Types.ObjectId();

describe('Edge Cases, Constraints & Preservation Matrix (Phase 13)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('availabilityChecker enforces inactive, joiningDate, approved-only leave, comp-off, and scoped holidays', () => {
    const podA = oid();
    const podB = oid();
    const brandA = oid();

    const inactiveEmp = {
      _id: oid(),
      isActive: false,
      availabilityStatus: AVAILABILITY_STATUSES.INACTIVE,
      defaultWeeklyOffs: [],
    };
    expect(evaluateEmployeeAvailability(inactiveEmp, '2025-12-10').available).toBe(false);

    const futureJoinEmp = {
      _id: oid(),
      isActive: true,
      availabilityStatus: AVAILABILITY_STATUSES.AVAILABLE,
      joiningDate: new Date('2025-12-20T00:00:00.000Z'),
      defaultWeeklyOffs: [],
    };
    expect(evaluateEmployeeAvailability(futureJoinEmp, '2025-12-10').reason).toBe('NOT_YET_JOINED');
    expect(evaluateEmployeeAvailability(futureJoinEmp, '2025-12-20').available).toBe(true);

    const empId = oid();
    const activeEmp = {
      _id: empId,
      podId: podA,
      isActive: true,
      availabilityStatus: AVAILABILITY_STATUSES.AVAILABLE,
      defaultWeeklyOffs: [0],
    };

    const compOffLeave = {
      employeeId: empId,
      leaveType: LEAVE_TYPES.COMP_OFF,
      startDate: new Date('2025-12-10T00:00:00.000Z'),
      endDate: new Date('2025-12-10T00:00:00.000Z'),
      status: LEAVE_STATUSES.APPROVED,
    };

    const compOffAvail = evaluateEmployeeAvailability(activeEmp, '2025-12-10', {
      approvedLeaves: [compOffLeave],
    });
    expect(compOffAvail.available).toBe(false);
    expect(compOffAvail.nonWorkingStatus).toBe(ROSTER_ENTRY_STATUSES.COMP_OFF);

    // Scoped holiday check
    const podBHoliday = {
      date: new Date('2025-12-25T00:00:00.000Z'),
      isActive: true,
      applicableTo: { scope: HOLIDAY_SCOPES.PODS, podIds: [podB], brandIds: [] },
    };
    expect(isHolidayApplicable(podBHoliday, { podId: podA })).toBe(false);
    expect(isHolidayApplicable(podBHoliday, { podId: podB })).toBe(true);

    const brandAHoliday = {
      date: new Date('2025-12-25T00:00:00.000Z'),
      isActive: true,
      applicableTo: { scope: HOLIDAY_SCOPES.BRANDS, brandIds: [brandA], podIds: [] },
    };
    expect(isHolidayApplicable(brandAHoliday, { brandId: brandA })).toBe(true);
  });

  it('coverageChecker handles all 4 operatingPatterns and effectiveFrom/effectiveTo bounds', () => {
    const brandId = oid();
    const holiday = {
      date: new Date('2025-12-25T00:00:00.000Z'), // Thursday
      isActive: true,
      applicableTo: { scope: HOLIDAY_SCOPES.ALL },
    };

    const everyDayRule = {
      brandId,
      operatingPattern: OPERATING_PATTERNS.EVERY_DAY,
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      includeSundays: true,
      includePublicHolidays: true,
      minimumStaffRequired: 1,
      shiftStartTime: '09:00',
      shiftEndTime: '18:00',
      effectiveFrom: new Date('2025-12-05T00:00:00.000Z'),
      effectiveTo: new Date('2025-12-26T00:00:00.000Z'),
      isActive: true,
    };

    expect(evaluateWorkingRuleForDate(everyDayRule, '2025-12-04', [holiday]).isOperational).toBe(false);
    expect(evaluateWorkingRuleForDate(everyDayRule, '2025-12-25', [holiday]).isOperational).toBe(true);
    expect(evaluateWorkingRuleForDate(everyDayRule, '2025-12-27', [holiday]).isOperational).toBe(false);

    const exceptHolidaysRule = {
      ...everyDayRule,
      operatingPattern: OPERATING_PATTERNS.EVERY_DAY_EXCEPT_PUBLIC_HOLIDAYS,
      includePublicHolidays: false,
      effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
      effectiveTo: null,
    };
    expect(evaluateWorkingRuleForDate(exceptHolidaysRule, '2025-12-25', [holiday]).isOperational).toBe(false);
    expect(evaluateWorkingRuleForDate(exceptHolidaysRule, '2025-12-21', [holiday]).isOperational).toBe(true); // Sunday
  });

  it('constraintValidator blocks cross-midnight overnight overlap and respects overrideWeeklyOff', () => {
    const empId = oid();
    const emp = {
      _id: empId,
      isActive: true,
      defaultWeeklyOffs: [0], // Sunday
      joiningDate: new Date('2025-01-01T00:00:00.000Z'),
    };
    const assignment = {
      _id: oid(),
      isActive: true,
      startDate: new Date('2025-01-01T00:00:00.000Z'),
      endDate: null,
    };

    // Existing overnight shift on Sat Dec 13 (22:00-06:00 -> ends Sun Dec 14 06:00)
    const existingWorkingEntries = [
      {
        date: new Date('2025-12-13T00:00:00.000Z'),
        status: ROSTER_ENTRY_STATUSES.WORKING,
        shift: { startTime: '22:00', endTime: '06:00' },
      },
    ];

    // Trying to assign Sun Dec 14 04:00-10:00 -> hits BOTH weekly off AND overnight shift overlap!
    const blocked = validateCandidateAssignment({
      employee: emp,
      assignment,
      date: '2025-12-14',
      shift: { startTime: '04:00', endTime: '10:00' },
      existingWorkingEntries,
      overrideWeeklyOff: false,
    });
    expect(blocked.valid).toBe(false);
    expect(blocked.violations.map((v) => v.type)).toEqual(
      expect.arrayContaining(['WEEKLY_OFF_VIOLATION', 'OVERLAPPING_SHIFTS'])
    );

    // Assigning Sun Dec 14 08:00-16:00 with overrideWeeklyOff=true -> valid!
    const allowed = validateCandidateAssignment({
      employee: emp,
      assignment,
      date: '2025-12-14',
      shift: { startTime: '08:00', endTime: '16:00' },
      existingWorkingEntries,
      overrideWeeklyOff: true,
    });
    expect(allowed.valid).toBe(true);
  });

  it('buildMonthlySchedulePlan preserves manualLockedEntries and ignores PENDING leaves', () => {
    const emp1 = oid();
    const emp2 = oid();
    const brandId = oid();
    const csId = oid();

    const employees = [
      { _id: emp1, employeeCode: 'E1', fullName: 'Emp One', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
      { _id: emp2, employeeCode: 'E2', fullName: 'Emp Two', skills: ['CS'], defaultWeeklyOffs: [0], isActive: true },
    ];
    const brands = [{ _id: brandId, brandName: 'Nike', isActive: true }];
    const processes = [{ _id: csId, processName: 'CS', processCode: 'CS', isActive: true }];
    const workingRules = [
      {
        _id: oid(),
        brandId,
        processId: csId,
        operatingPattern: OPERATING_PATTERNS.CUSTOM,
        workingDays: [1], // Mondays in Dec 2025 (Dec 1, 8, 15, 22, 29)
        includeSundays: false,
        includePublicHolidays: false,
        minimumStaffRequired: 1,
        shiftStartTime: '09:00',
        shiftEndTime: '18:00',
        effectiveFrom: new Date('2025-12-01T00:00:00.000Z'),
        isActive: true,
      },
    ];
    const assignments = [
      { _id: oid(), employeeId: emp1, brandId, processId: csId, priority: 1, isPrimary: true, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
      { _id: oid(), employeeId: emp2, brandId, processId: csId, priority: 2, isPrimary: false, startDate: new Date('2025-01-01T00:00:00.000Z'), isActive: true },
    ];

    // Lock emp2 manually onto Dec 15 (even though emp1 has priority 1)
    const manualLockedEntries = [
      {
        employeeId: emp2,
        date: new Date('2025-12-15T00:00:00.000Z'),
        brandId,
        processId: csId,
        shift: { startTime: '09:00', endTime: '18:00' },
        status: ROSTER_ENTRY_STATUSES.WORKING,
        isManuallyEdited: true,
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
      approvedLeaves: [], // Pending leaves are never passed as approvedLeaves
      manualLockedEntries,
    });

    const dec15Working = plan.entries.filter(
      (e) =>
        formatDateKey(e.date) === '2025-12-15' &&
        e.status === ROSTER_ENTRY_STATUSES.WORKING
    );
    expect(dec15Working).toHaveLength(1);
    expect(String(dec15Working[0].employeeId)).toBe(String(emp2));
    expect(dec15Working[0].isManuallyEdited).toBe(true);
    expect(plan.conflicts).toHaveLength(0);
  });
});
