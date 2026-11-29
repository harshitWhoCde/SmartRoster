import {
  CONFLICT_RESOLUTION_STATUSES,
  CONFLICT_SEVERITIES,
  CONFLICT_TYPES,
  ROSTER_ENTRY_STATUSES,
} from '../../utils/constants.js';
import {
  doDatedShiftsOverlap,
  formatDateKey,
  getDayOfWeekUtc,
  getDaysInMonth,
  isDateInRange,
  toUtcMidnight,
} from '../../utils/dateUtils.js';
import { evaluateEmployeeAvailability } from './availabilityChecker.js';
import { evaluateWorkingRuleForDate } from './coverageChecker.js';

/**
 * Finds active employees qualified for processCode who are available on date
 * and do not already have an overlapping WORKING shift on that date.
 */
export function findSuggestedReplacements({
  date,
  shift,
  processCode,
  excludeEmployeeIds = new Set(),
  employees = [],
  approvedLeaves = [],
  holidays = [],
  workingEntriesByEmployee = new Map(),
}) {
  const normalizedCode = String(processCode || '').toUpperCase();
  const candidates = [];

  for (const emp of employees) {
    const empIdStr = String(emp._id);
    if (excludeEmployeeIds.has(empIdStr)) continue;
    if (!emp.isActive) continue;

    if (normalizedCode && !(emp.skills || []).includes(normalizedCode)) {
      continue;
    }

    const avail = evaluateEmployeeAvailability(emp, date, {
      approvedLeaves,
      holidays,
    });
    if (!avail.available) continue;

    const existingEntries = workingEntriesByEmployee.get(empIdStr) || [];
    const hasOverlap =
      shift?.startTime &&
      shift?.endTime &&
      existingEntries.some(
        (e) =>
          e.shift?.startTime &&
          e.shift?.endTime &&
          doDatedShiftsOverlap(
            date,
            shift.startTime,
            shift.endTime,
            e.date,
            e.shift.startTime,
            e.shift.endTime
          )
      );

    if (!hasOverlap) {
      candidates.push({
        emp,
        existingShiftCount: existingEntries.length,
      });
    }
  }

  candidates.sort((a, b) => a.existingShiftCount - b.existingShiftCount);
  return candidates.slice(0, 5).map((c) => c.emp);
}

/**
 * Scans a full set of monthly roster entries against active rules, leaves,
 * assignments, and employee constraints. Returns { conflicts, summary }.
 */
export function detectRosterConflicts({
  month,
  year,
  entries = [],
  employees = [],
  brands = [],
  processes = [],
  workingRules = [],
  assignments = [],
  approvedLeaves = [],
  holidays = [],
}) {
  const conflicts = [];
  const employeeMap = new Map(employees.map((e) => [String(e._id), e]));
  const brandMap = new Map(brands.map((b) => [String(b._id), b]));
  const processMap = new Map(processes.map((p) => [String(p._id), p]));
  const assignmentMap = new Map(assignments.map((a) => [String(a._id), a]));

  const workingEntriesByEmployee = new Map();
  const workingCountBySlice = new Map(); // `${dateKey}|${brandId}|${processId}` -> count
  const assignedEmpsBySlice = new Map();

  for (const entry of entries) {
    if (entry.status !== ROSTER_ENTRY_STATUSES.WORKING) continue;
    const empId = String(entry.employeeId?._id || entry.employeeId);
    const dateKey = formatDateKey(entry.date);

    if (!workingEntriesByEmployee.has(empId)) {
      workingEntriesByEmployee.set(empId, []);
    }
    workingEntriesByEmployee.get(empId).push(entry);

    if (entry.brandId && entry.processId) {
      const sliceKey = `${dateKey}|${String(entry.brandId?._id || entry.brandId)}|${String(entry.processId?._id || entry.processId)}`;
      workingCountBySlice.set(sliceKey, (workingCountBySlice.get(sliceKey) || 0) + 1);
      if (!assignedEmpsBySlice.has(sliceKey)) {
        assignedEmpsBySlice.set(sliceKey, new Set());
      }
      assignedEmpsBySlice.get(sliceKey).add(empId);
    }
  }

  // Track which brands have multiple active processes (for multi-brand/process gap context)
  const activeProcessesPerBrand = new Map();
  for (const rule of workingRules) {
    if (!rule.isActive) continue;
    const bId = String(rule.brandId?._id || rule.brandId);
    if (!activeProcessesPerBrand.has(bId)) activeProcessesPerBrand.set(bId, new Set());
    activeProcessesPerBrand.get(bId).add(String(rule.processId?._id || rule.processId));
  }

  // 1. Entry-level validations
  for (const entry of entries) {
    const empId = String(entry.employeeId?._id || entry.employeeId);
    const emp = employeeMap.get(empId);
    const date = toUtcMidnight(entry.date);
    const dateKey = formatDateKey(date);
    const bId = entry.brandId ? String(entry.brandId?._id || entry.brandId) : null;
    const pId = entry.processId ? String(entry.processId?._id || entry.processId) : null;
    const brandName = brandMap.get(bId)?.brandName || 'Brand';
    const processName = processMap.get(pId)?.processName || 'Process';

    if (entry.needsRevalidation) {
      conflicts.push({
        month,
        year,
        conflictType: CONFLICT_TYPES.NEEDS_REVALIDATION,
        severity: CONFLICT_SEVERITIES.MEDIUM,
        date,
        brandId: bId,
        processId: pId,
        employeeId: empId,
        explanation: `${emp?.fullName || 'Employee'}'s entry on ${dateKey} requires revalidation after a schedule or leave change.`,
        suggestedAction: 'Review and revalidate this shift entry.',
        suggestedReplacementIds: [],
        resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
      });
    }

    if (entry.status !== ROSTER_ENTRY_STATUSES.WORKING) continue;

    if (!emp || !emp.isActive) {
      conflicts.push({
        month,
        year,
        conflictType: CONFLICT_TYPES.INACTIVE_EMPLOYEE_ASSIGNED,
        severity: CONFLICT_SEVERITIES.CRITICAL,
        date,
        brandId: bId,
        processId: pId,
        employeeId: empId,
        explanation: `Inactive employee (${emp?.fullName || empId}) is scheduled WORKING for ${brandName} ${processName} on ${dateKey}.`,
        suggestedAction: 'Reassign shift to an active employee.',
        suggestedReplacementIds: [],
        resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
      });
    }

    const onLeave = approvedLeaves.some(
      (l) =>
        String(l.employeeId?._id || l.employeeId) === empId &&
        isDateInRange(date, l.startDate, l.endDate)
    );
    if (onLeave) {
      conflicts.push({
        month,
        year,
        conflictType: CONFLICT_TYPES.LEAVE_CONFLICT,
        severity: CONFLICT_SEVERITIES.CRITICAL,
        date,
        brandId: bId,
        processId: pId,
        employeeId: empId,
        explanation: `${emp?.fullName || 'Employee'} is on approved leave on ${dateKey} but scheduled for ${brandName} ${processName}.`,
        suggestedAction: 'Mark entry as LEAVE and assign a replacement.',
        suggestedReplacementIds: [],
        resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
      });
    }

    const dayOfWeek = getDayOfWeekUtc(date);
    if (emp && (emp.defaultWeeklyOffs || []).includes(dayOfWeek) && !entry.overrideApproved) {
      conflicts.push({
        month,
        year,
        conflictType: CONFLICT_TYPES.WEEKLY_OFF_VIOLATION,
        severity: CONFLICT_SEVERITIES.MEDIUM,
        date,
        brandId: bId,
        processId: pId,
        employeeId: empId,
        explanation: `${emp.fullName} is scheduled WORKING on their default weekly off (${dateKey}) without an approved override.`,
        suggestedAction: 'Approve weekly-off override or reassign shift.',
        suggestedReplacementIds: [],
        resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
      });
    }

    if (entry.assignmentId) {
      const assignment = assignmentMap.get(String(entry.assignmentId));
      if (
        !assignment ||
        !assignment.isActive ||
        !isDateInRange(date, assignment.startDate, assignment.endDate || null)
      ) {
        conflicts.push({
          month,
          year,
          conflictType: CONFLICT_TYPES.EXPIRED_OR_INVALID_ASSIGNMENT,
          severity: CONFLICT_SEVERITIES.HIGH,
          date,
          brandId: bId,
          processId: pId,
          employeeId: empId,
          explanation: `Assignment for ${emp?.fullName || 'Employee'} on ${brandName} ${processName} is inactive or expired on ${dateKey}.`,
          suggestedAction: 'Update assignment validity dates or reassign.',
          suggestedReplacementIds: [],
          resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
        });
      }
    }
  }

  // 2. Overlapping shifts per employee (including adjacent overnight shifts)
  const seenOverlapPairs = new Set();
  for (const [empId, empWorkingEntries] of workingEntriesByEmployee.entries()) {
    const emp = employeeMap.get(empId);
    for (let i = 0; i < empWorkingEntries.length; i += 1) {
      for (let j = i + 1; j < empWorkingEntries.length; j += 1) {
        const a = empWorkingEntries[i];
        const b = empWorkingEntries[j];
        if (!a.shift?.startTime || !a.shift?.endTime || !b.shift?.startTime || !b.shift?.endTime) {
          continue;
        }
        if (
          doDatedShiftsOverlap(
            a.date,
            a.shift.startTime,
            a.shift.endTime,
            b.date,
            b.shift.startTime,
            b.shift.endTime
          )
        ) {
          const pairKey = [empId, formatDateKey(a.date), a.shift.startTime, formatDateKey(b.date), b.shift.startTime].join('|');
          if (seenOverlapPairs.has(pairKey)) continue;
          seenOverlapPairs.add(pairKey);

          conflicts.push({
            month,
            year,
            conflictType: CONFLICT_TYPES.OVERLAPPING_SHIFTS,
            severity: CONFLICT_SEVERITIES.CRITICAL,
            date: toUtcMidnight(a.date),
            brandId: a.brandId || null,
            processId: a.processId || null,
            employeeId: empId,
            explanation: `${emp?.fullName || 'Employee'} has overlapping shifts (${a.shift.startTime}-${a.shift.endTime} on ${formatDateKey(a.date)} and ${b.shift.startTime}-${b.shift.endTime} on ${formatDateKey(b.date)}).`,
            suggestedAction: 'Reassign one of the overlapping brand shifts.',
            suggestedReplacementIds: [],
            resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
          });
        }
      }
    }
  }

  // 3. Brand + Process daily coverage verification
  const days = getDaysInMonth(year, month);
  let totalRequiredSlots = 0;
  let totalFilledSlots = 0;

  for (const date of days) {
    const dateKey = formatDateKey(date);
    for (const rule of workingRules) {
      const bId = String(rule.brandId?._id || rule.brandId);
      const pId = String(rule.processId?._id || rule.processId);
      const brand = brandMap.get(bId);
      const proc = processMap.get(pId);
      if (brand && !brand.isActive) continue;
      if (proc && !proc.isActive) continue;

      const evalRule = evaluateWorkingRuleForDate(rule, date, holidays);
      if (!evalRule.isOperational) continue;

      const required = evalRule.requiredStaff;
      const sliceKey = `${dateKey}|${bId}|${pId}`;
      const filled = workingCountBySlice.get(sliceKey) || 0;

      totalRequiredSlots += required;
      totalFilledSlots += Math.min(filled, required);

      if (filled < required) {
        const excludeIds = assignedEmpsBySlice.get(sliceKey) || new Set();
        const backups = findSuggestedReplacements({
          date,
          shift: evalRule.shift,
          processCode: proc?.processCode,
          excludeEmployeeIds: excludeIds,
          employees,
          approvedLeaves,
          holidays,
          workingEntriesByEmployee,
        });

        const backupNames = backups.map((b) => b.fullName).join(', ');
        const isZero = filled === 0;
        const isMultiProcessBrand = (activeProcessesPerBrand.get(bId)?.size || 0) > 1;

        conflicts.push({
          month,
          year,
          conflictType: isZero
            ? CONFLICT_TYPES.NO_COVERAGE
            : isMultiProcessBrand
              ? CONFLICT_TYPES.PROCESS_GAP_MULTI_BRAND
              : CONFLICT_TYPES.INSUFFICIENT_STAFFING,
          severity: isZero ? CONFLICT_SEVERITIES.CRITICAL : CONFLICT_SEVERITIES.HIGH,
          date,
          brandId: bId,
          processId: pId,
          employeeId: null,
          explanation: isZero
            ? `${brand?.brandName || 'Brand'} (${proc?.processName || 'Process'}) requires ${required} staff on ${dateKey} but has 0 scheduled.`
            : `${brand?.brandName || 'Brand'} (${proc?.processName || 'Process'}) requires ${required} staff on ${dateKey} but only ${filled} scheduled.`,
          suggestedAction:
            backups.length > 0
              ? `Suggested qualified backup(s): ${backupNames}.`
              : 'No qualified backup available without conflict; hire/cross-train or approve weekly-off override.',
          suggestedReplacementIds: backups.map((b) => b._id),
          resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
        });
      }
    }
  }

  // 4. Compute summary stats
  const counts = {
    totalEntries: entries.length,
    workingCount: 0,
    weeklyOffCount: 0,
    leaveCount: 0,
    holidayCount: 0,
    compOffCount: 0,
    notRequiredCount: 0,
  };

  for (const entry of entries) {
    switch (entry.status) {
      case ROSTER_ENTRY_STATUSES.WORKING:
        counts.workingCount += 1;
        break;
      case ROSTER_ENTRY_STATUSES.WEEKLY_OFF:
        counts.weeklyOffCount += 1;
        break;
      case ROSTER_ENTRY_STATUSES.LEAVE:
        counts.leaveCount += 1;
        break;
      case ROSTER_ENTRY_STATUSES.PUBLIC_HOLIDAY:
        counts.holidayCount += 1;
        break;
      case ROSTER_ENTRY_STATUSES.COMP_OFF:
        counts.compOffCount += 1;
        break;
      default:
        counts.notRequiredCount += 1;
        break;
    }
  }

  const coveragePercentage =
    totalRequiredSlots === 0
      ? 100
      : Number(((totalFilledSlots / totalRequiredSlots) * 100).toFixed(1));

  return {
    conflicts,
    summary: {
      ...counts,
      openConflictsCount: conflicts.length,
      coveragePercentage,
    },
  };
}
