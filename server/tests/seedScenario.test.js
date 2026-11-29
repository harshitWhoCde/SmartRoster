import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { buildMonthlySchedulePlan } from '../src/services/roster/rosterGenerator.js';
import {
  CONFLICT_TYPES,
  HOLIDAY_SCOPES,
  LEAVE_STATUSES,
  LEAVE_TYPES,
  OPERATING_PATTERNS,
  ROSTER_ENTRY_STATUSES,
} from '../src/utils/constants.js';
import { formatDateKey } from '../src/utils/dateUtils.js';

const oid = () => new mongoose.Types.ObjectId();

describe('End-to-End 30-Employee / 10-Brand Seed Scenario Verification', () => {
  it('simulates full 30-employee, 10-brand (80/20), 4-process month demonstrating Cases 1-5', () => {
    const year = 2025;
    const month = 12;

    const csId = oid();
    const accId = oid();
    const retId = oid();
    const ndrId = oid();
    const processes = [
      { _id: csId, processName: 'Customer Support', processCode: 'CS', isActive: true },
      { _id: accId, processName: 'ACC', processCode: 'ACC', isActive: true },
      { _id: retId, processName: 'Retention', processCode: 'RET', isActive: true },
      { _id: ndrId, processName: 'NDR', processCode: 'NDR', isActive: true },
    ];

    const brandCodes = [
      'NIKE', 'PUMA', 'ZARA', 'BOAT', 'NYKAA',
      'LENSKART', 'SUGAR', 'NOISE', 'MAMAEARTH', 'ADIDAS',
    ];
    const brands = brandCodes.map((code) => ({
      _id: oid(),
      brandName: code,
      brandCode: code,
      isActive: true,
    }));
    const bMap = new Map(brands.map((b) => [b.brandCode, b]));

    const employees = Array.from({ length: 30 }, (_, i) => {
      const idx = i + 1;
      const code = `EMP${String(idx).padStart(3, '0')}`;
      let skills = ['CS', 'ACC'];
      if (idx === 1) skills = ['CS', 'ACC', 'RET'];
      if (idx === 10) skills = ['ACC'];
      if (idx === 11) skills = ['NDR'];
      if (idx === 9) skills = ['CS'];
      if (idx === 30) skills = ['CS', 'ACC', 'RET', 'NDR'];
      return {
        _id: oid(),
        employeeCode: code,
        fullName: `Employee ${idx}`,
        skills,
        defaultWeeklyOffs: [0],
        isActive: true,
        joiningDate: new Date('2025-01-10T00:00:00.000Z'),
      };
    });
    const eMap = new Map(employees.map((e) => [e.employeeCode, e]));

    const assignStart = new Date('2025-01-01T00:00:00.000Z');
    const ruleStart = new Date('2025-12-01T00:00:00.000Z');

    const assignments = [
      // Case 1: Nike single employee EMP001 handles CS, ACC, RET
      { _id: oid(), employeeId: eMap.get('EMP001')._id, brandId: bMap.get('NIKE')._id, processId: csId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP001')._id, brandId: bMap.get('NIKE')._id, processId: accId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP001')._id, brandId: bMap.get('NIKE')._id, processId: retId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      // Remaining 7 single-resource brands
      { _id: oid(), employeeId: eMap.get('EMP003')._id, brandId: bMap.get('PUMA')._id, processId: csId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP004')._id, brandId: bMap.get('ZARA')._id, processId: csId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP005')._id, brandId: bMap.get('BOAT')._id, processId: csId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP006')._id, brandId: bMap.get('NYKAA')._id, processId: csId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP020')._id, brandId: bMap.get('LENSKART')._id, processId: csId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP021')._id, brandId: bMap.get('SUGAR')._id, processId: accId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP008')._id, brandId: bMap.get('NOISE')._id, processId: csId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      // Case 2: Mamaearth 3 specialists
      { _id: oid(), employeeId: eMap.get('EMP009')._id, brandId: bMap.get('MAMAEARTH')._id, processId: csId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP010')._id, brandId: bMap.get('MAMAEARTH')._id, processId: accId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP011')._id, brandId: bMap.get('MAMAEARTH')._id, processId: ndrId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      // Case 3: Adidas shared CS (2 staff)
      { _id: oid(), employeeId: eMap.get('EMP012')._id, brandId: bMap.get('ADIDAS')._id, processId: csId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP013')._id, brandId: bMap.get('ADIDAS')._id, processId: csId, priority: 2, isPrimary: false, startDate: assignStart, isActive: true },
      // Case 4: Cross-brand employee EMP015
      { _id: oid(), employeeId: eMap.get('EMP015')._id, brandId: bMap.get('PUMA')._id, processId: accId, priority: 1, isPrimary: true, startDate: assignStart, isActive: true },
      { _id: oid(), employeeId: eMap.get('EMP015')._id, brandId: bMap.get('BOAT')._id, processId: accId, priority: 2, isPrimary: false, startDate: assignStart, isActive: true },
    ];

    const workingRules = [
      // Nike 7 days staggered shifts
      { _id: oid(), brandId: bMap.get('NIKE')._id, processId: csId, operatingPattern: OPERATING_PATTERNS.EVERY_DAY, workingDays: [0, 1, 2, 3, 4, 5, 6], includeSundays: true, includePublicHolidays: true, minimumStaffRequired: 1, shiftStartTime: '09:00', shiftEndTime: '13:00', effectiveFrom: ruleStart, isActive: true },
      { _id: oid(), brandId: bMap.get('NIKE')._id, processId: accId, operatingPattern: OPERATING_PATTERNS.EVERY_DAY, workingDays: [0, 1, 2, 3, 4, 5, 6], includeSundays: true, includePublicHolidays: true, minimumStaffRequired: 1, shiftStartTime: '13:00', shiftEndTime: '16:00', effectiveFrom: ruleStart, isActive: true },
      { _id: oid(), brandId: bMap.get('NIKE')._id, processId: retId, operatingPattern: OPERATING_PATTERNS.EVERY_DAY, workingDays: [0, 1, 2, 3, 4, 5, 6], includeSundays: true, includePublicHolidays: true, minimumStaffRequired: 1, shiftStartTime: '16:00', shiftEndTime: '18:00', effectiveFrom: ruleStart, isActive: true },
      // Adidas CS: Mon-Sat, 1 required on Saturday, 1 on weekdays for shared failover
      { _id: oid(), brandId: bMap.get('ADIDAS')._id, processId: csId, operatingPattern: OPERATING_PATTERNS.EVERY_DAY_EXCEPT_PUBLIC_HOLIDAYS, workingDays: [1, 2, 3, 4, 5, 6], includeSundays: false, includePublicHolidays: false, minimumStaffRequired: 1, shiftStartTime: '09:00', shiftEndTime: '18:00', effectiveFrom: ruleStart, isActive: true },
      // Mamaearth
      { _id: oid(), brandId: bMap.get('MAMAEARTH')._id, processId: csId, operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS, workingDays: [1, 2, 3, 4, 5], includeSundays: false, includePublicHolidays: false, minimumStaffRequired: 1, shiftStartTime: '09:00', shiftEndTime: '18:00', effectiveFrom: ruleStart, isActive: true },
      { _id: oid(), brandId: bMap.get('MAMAEARTH')._id, processId: accId, operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS, workingDays: [1, 2, 3, 4, 5], includeSundays: false, includePublicHolidays: false, minimumStaffRequired: 1, shiftStartTime: '09:00', shiftEndTime: '18:00', effectiveFrom: ruleStart, isActive: true },
      { _id: oid(), brandId: bMap.get('MAMAEARTH')._id, processId: ndrId, operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS, workingDays: [1, 2, 3, 4, 5], includeSundays: false, includePublicHolidays: false, minimumStaffRequired: 1, shiftStartTime: '09:00', shiftEndTime: '18:00', effectiveFrom: ruleStart, isActive: true },
      // Cross-brand compatible windows
      { _id: oid(), brandId: bMap.get('PUMA')._id, processId: accId, operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS, workingDays: [1, 2, 3, 4, 5], includeSundays: false, includePublicHolidays: false, minimumStaffRequired: 1, shiftStartTime: '09:00', shiftEndTime: '13:00', effectiveFrom: ruleStart, isActive: true },
      { _id: oid(), brandId: bMap.get('BOAT')._id, processId: accId, operatingPattern: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS, workingDays: [1, 2, 3, 4, 5], includeSundays: false, includePublicHolidays: false, minimumStaffRequired: 1, shiftStartTime: '14:00', shiftEndTime: '18:00', effectiveFrom: ruleStart, isActive: true },
      // Case 5: Noise requires 2 on Monday with only 1 assigned
      { _id: oid(), brandId: bMap.get('NOISE')._id, processId: csId, operatingPattern: OPERATING_PATTERNS.CUSTOM, workingDays: [1, 2, 3, 4, 5], includeSundays: false, includePublicHolidays: false, minimumStaffRequired: 1, requiredStaffByDay: { 1: 2 }, shiftStartTime: '09:00', shiftEndTime: '18:00', effectiveFrom: ruleStart, isActive: true },
    ];

    const approvedLeaves = [
      { _id: oid(), employeeId: eMap.get('EMP001')._id, leaveType: LEAVE_TYPES.PLANNED_LEAVE, startDate: new Date('2025-12-15T00:00:00.000Z'), endDate: new Date('2025-12-15T00:00:00.000Z'), status: LEAVE_STATUSES.APPROVED },
      { _id: oid(), employeeId: eMap.get('EMP009')._id, leaveType: LEAVE_TYPES.SICK_LEAVE, startDate: new Date('2025-12-18T00:00:00.000Z'), endDate: new Date('2025-12-18T00:00:00.000Z'), status: LEAVE_STATUSES.APPROVED },
      { _id: oid(), employeeId: eMap.get('EMP012')._id, leaveType: LEAVE_TYPES.COMP_OFF, startDate: new Date('2025-12-10T00:00:00.000Z'), endDate: new Date('2025-12-10T00:00:00.000Z'), status: LEAVE_STATUSES.APPROVED },
    ];

    const holidays = [
      { _id: oid(), holidayName: 'Christmas', date: new Date('2025-12-25T00:00:00.000Z'), isActive: true, applicableTo: { scope: HOLIDAY_SCOPES.ALL } },
    ];

    const plan = buildMonthlySchedulePlan({
      month,
      year,
      employees,
      brands,
      processes,
      workingRules,
      assignments,
      approvedLeaves,
      holidays,
    });

    // 30 employees * 31 days minimum entries (+ extra staggered shifts for Nike/cross-brand)
    expect(plan.entries.length).toBeGreaterThanOrEqual(30 * 31);

    // Case 1: Dec 15 Nike NO_COVERAGE conflicts (3) with EMP030 suggested
    const nikeDec15 = plan.conflicts.filter(
      (c) =>
        formatDateKey(c.date) === '2025-12-15' &&
        String(c.brandId) === String(bMap.get('NIKE')._id)
    );
    expect(nikeDec15).toHaveLength(3);
    expect(nikeDec15[0].suggestedReplacementIds.length).toBeGreaterThan(0);
    const nikeRetDec15 = nikeDec15.find(
      (c) => String(c.processId) === String(retId)
    );
    expect(nikeRetDec15.suggestedReplacementIds.map(String)).toContain(
      String(eMap.get('EMP030')._id)
    );

    // Case 2: Dec 18 Mamaearth CS gap only (ACC & NDR covered)
    const mamaDec18 = plan.conflicts.filter(
      (c) =>
        formatDateKey(c.date) === '2025-12-18' &&
        String(c.brandId) === String(bMap.get('MAMAEARTH')._id)
    );
    expect(mamaDec18).toHaveLength(1);
    expect(String(mamaDec18[0].processId)).toBe(String(csId));

    // Case 3: Adidas has ZERO conflicts across the entire month despite Dec 10 Comp-Off
    const adidasConflicts = plan.conflicts.filter(
      (c) => String(c.brandId) === String(bMap.get('ADIDAS')._id)
    );
    expect(adidasConflicts).toHaveLength(0);

    // Case 4: EMP015 works both Puma ACC (09-13) and Boat ACC (14-18) on Dec 16 with zero overlap
    const emp15Dec16 = plan.entries.filter(
      (e) =>
        String(e.employeeId) === String(eMap.get('EMP015')._id) &&
        formatDateKey(e.date) === '2025-12-16' &&
        e.status === ROSTER_ENTRY_STATUSES.WORKING
    );
    expect(emp15Dec16).toHaveLength(2);

    // Case 5: Noise Monday Dec 1 flags INSUFFICIENT_STAFFING
    const noiseDec1 = plan.conflicts.filter(
      (c) =>
        formatDateKey(c.date) === '2025-12-01' &&
        String(c.brandId) === String(bMap.get('NOISE')._id)
    );
    expect(noiseDec1).toHaveLength(1);
    expect(noiseDec1[0].conflictType).toBe(CONFLICT_TYPES.INSUFFICIENT_STAFFING);
  });
});
