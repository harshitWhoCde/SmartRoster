import { CONFLICT_TYPES, ROSTER_ENTRY_STATUSES } from '../../utils/constants.js';
import {
  doDatedShiftsOverlap,
  formatDateKey,
  getDayOfWeekUtc,
  isDateInRange,
  toUtcMidnight,
} from '../../utils/dateUtils.js';

/**
 * Enforces mandatory hard constraints for assigning an employee to a shift on a date.
 * Returns { valid: boolean, violations: Array<{ type, message }> }.
 */
export function validateCandidateAssignment({
  employee,
  assignment,
  date,
  shift,
  existingWorkingEntries = [],
  approvedLeaves = [],
  overrideWeeklyOff = false,
}) {
  const violations = [];
  const targetDate = toUtcMidnight(date);
  const dateKey = formatDateKey(targetDate);

  if (!employee || !employee.isActive) {
    violations.push({
      type: CONFLICT_TYPES.INACTIVE_EMPLOYEE_ASSIGNED,
      message: 'Employee is inactive and cannot be scheduled.',
    });
  }

  if (employee?.joiningDate && targetDate < toUtcMidnight(employee.joiningDate)) {
    violations.push({
      type: CONFLICT_TYPES.EXPIRED_OR_INVALID_ASSIGNMENT,
      message: `Date ${dateKey} is before employee joining date.`,
    });
  }

  if (
    !assignment ||
    !assignment.isActive ||
    !isDateInRange(targetDate, assignment.startDate, assignment.endDate || null)
  ) {
    violations.push({
      type: CONFLICT_TYPES.EXPIRED_OR_INVALID_ASSIGNMENT,
      message: `No active assignment valid on ${dateKey}.`,
    });
  }

  const onApprovedLeave = approvedLeaves.some(
    (leave) =>
      String(leave.employeeId?._id || leave.employeeId) === String(employee?._id) &&
      isDateInRange(targetDate, leave.startDate, leave.endDate)
  );
  if (onApprovedLeave) {
    violations.push({
      type: CONFLICT_TYPES.LEAVE_CONFLICT,
      message: `Employee has approved leave on ${dateKey}.`,
    });
  }

  const dayOfWeek = getDayOfWeekUtc(targetDate);
  if (
    !overrideWeeklyOff &&
    (employee?.defaultWeeklyOffs || []).includes(dayOfWeek)
  ) {
    violations.push({
      type: CONFLICT_TYPES.WEEKLY_OFF_VIOLATION,
      message: `Employee has default weekly off on ${dateKey}.`,
    });
  }

  if (shift?.startTime && shift?.endTime) {
    for (const existing of existingWorkingEntries) {
      if (existing.status !== ROSTER_ENTRY_STATUSES.WORKING) continue;
      if (!existing.shift?.startTime || !existing.shift?.endTime) continue;

      if (
        doDatedShiftsOverlap(
          targetDate,
          shift.startTime,
          shift.endTime,
          existing.date,
          existing.shift.startTime,
          existing.shift.endTime
        )
      ) {
        violations.push({
          type: CONFLICT_TYPES.OVERLAPPING_SHIFTS,
          message: `Shift ${shift.startTime}-${shift.endTime} overlaps existing shift ${existing.shift.startTime}-${existing.shift.endTime}.`,
        });
        break;
      }
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}
