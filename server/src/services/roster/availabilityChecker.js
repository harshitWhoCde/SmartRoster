import {
  AVAILABILITY_STATUSES,
  HOLIDAY_SCOPES,
  LEAVE_TYPES,
  ROSTER_ENTRY_STATUSES,
} from '../../utils/constants.js';
import {
  getDayOfWeekUtc,
  isDateInRange,
  toUtcMidnight,
} from '../../utils/dateUtils.js';

/**
 * Checks whether a holiday applies to the given brandId and/or podId.
 */
export function isHolidayApplicable(holiday, { brandId = null, podId = null } = {}) {
  if (!holiday || !holiday.isActive) return false;
  const scope = holiday.applicableTo?.scope || HOLIDAY_SCOPES.ALL;
  if (scope === HOLIDAY_SCOPES.ALL) return true;
  if (scope === HOLIDAY_SCOPES.BRANDS && brandId) {
    return (holiday.applicableTo.brandIds || []).some(
      (id) => String(id) === String(brandId)
    );
  }
  if (scope === HOLIDAY_SCOPES.PODS && podId) {
    return (holiday.applicableTo.podIds || []).some(
      (id) => String(id) === String(podId)
    );
  }
  return false;
}

/**
 * Evaluates a single employee's baseline availability on a specific calendar date.
 * Returns { available, reason, nonWorkingStatus, leave, isHolidayForEmployee }.
 */
export function evaluateEmployeeAvailability(
  employee,
  date,
  { approvedLeaves = [], holidays = [] } = {}
) {
  const targetDate = toUtcMidnight(date);

  if (
    !employee ||
    !employee.isActive ||
    employee.availabilityStatus === AVAILABILITY_STATUSES.INACTIVE
  ) {
    return {
      available: false,
      reason: 'INACTIVE_EMPLOYEE',
      nonWorkingStatus: ROSTER_ENTRY_STATUSES.NOT_REQUIRED,
    };
  }

  if (employee.joiningDate && targetDate < toUtcMidnight(employee.joiningDate)) {
    return {
      available: false,
      reason: 'NOT_YET_JOINED',
      nonWorkingStatus: ROSTER_ENTRY_STATUSES.NOT_REQUIRED,
    };
  }

  // Only APPROVED leaves block scheduling
  const matchingLeave = approvedLeaves.find(
    (leave) =>
      String(leave.employeeId?._id || leave.employeeId) === String(employee._id) &&
      isDateInRange(targetDate, leave.startDate, leave.endDate)
  );

  if (matchingLeave) {
    const status =
      matchingLeave.leaveType === LEAVE_TYPES.COMP_OFF
        ? ROSTER_ENTRY_STATUSES.COMP_OFF
        : ROSTER_ENTRY_STATUSES.LEAVE;
    return {
      available: false,
      reason:
        matchingLeave.leaveType === LEAVE_TYPES.COMP_OFF
          ? 'APPROVED_COMP_OFF'
          : 'APPROVED_LEAVE',
      nonWorkingStatus: status,
      leave: matchingLeave,
    };
  }

  const dayOfWeek = getDayOfWeekUtc(targetDate);
  if ((employee.defaultWeeklyOffs || []).includes(dayOfWeek)) {
    return {
      available: false,
      reason: 'WEEKLY_OFF',
      nonWorkingStatus: ROSTER_ENTRY_STATUSES.WEEKLY_OFF,
    };
  }

  const podHoliday = holidays.find(
    (h) =>
      toUtcMidnight(h.date).getTime() === targetDate.getTime() &&
      isHolidayApplicable(h, { podId: employee.podId })
  );

  return {
    available: true,
    reason: 'AVAILABLE',
    nonWorkingStatus: podHoliday
      ? ROSTER_ENTRY_STATUSES.PUBLIC_HOLIDAY
      : ROSTER_ENTRY_STATUSES.NOT_REQUIRED,
    isHolidayForEmployee: Boolean(podHoliday),
    holiday: podHoliday || null,
  };
}
