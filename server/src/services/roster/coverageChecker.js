import { OPERATING_PATTERNS } from '../../utils/constants.js';
import {
  getDayOfWeekUtc,
  isDateInRange,
  toUtcMidnight,
} from '../../utils/dateUtils.js';
import { isHolidayApplicable } from './availabilityChecker.js';

/**
 * Determines whether a (brandId, processId) WorkingRule is operational on a date
 * and how many staff it requires for that specific weekday.
 */
export function evaluateWorkingRuleForDate(workingRule, date, holidays = []) {
  if (!workingRule || !workingRule.isActive) {
    return { isOperational: false, requiredStaff: 0, reason: 'RULE_INACTIVE' };
  }

  const targetDate = toUtcMidnight(date);
  if (
    !isDateInRange(
      targetDate,
      workingRule.effectiveFrom,
      workingRule.effectiveTo || null
    )
  ) {
    return { isOperational: false, requiredStaff: 0, reason: 'OUTSIDE_EFFECTIVE_DATES' };
  }

  const dayOfWeek = getDayOfWeekUtc(targetDate);
  const workingDays = workingRule.workingDays || [];

  if (!workingDays.includes(dayOfWeek)) {
    return { isOperational: false, requiredStaff: 0, reason: 'NON_WORKING_DAY' };
  }

  if (
    dayOfWeek === 0 &&
    !workingRule.includeSundays &&
    workingRule.operatingPattern !== OPERATING_PATTERNS.CUSTOM
  ) {
    return { isOperational: false, requiredStaff: 0, reason: 'SUNDAY_OFF' };
  }

  const applicableHoliday = holidays.find(
    (h) =>
      toUtcMidnight(h.date).getTime() === targetDate.getTime() &&
      isHolidayApplicable(h, { brandId: workingRule.brandId?._id || workingRule.brandId })
  );

  const respectsHolidays =
    !workingRule.includePublicHolidays ||
    workingRule.operatingPattern === OPERATING_PATTERNS.EVERY_DAY_EXCEPT_PUBLIC_HOLIDAYS ||
    workingRule.operatingPattern === OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS;

  if (applicableHoliday && respectsHolidays) {
    return {
      isOperational: false,
      requiredStaff: 0,
      reason: 'PUBLIC_HOLIDAY',
      holiday: applicableHoliday,
    };
  }

  const perDayMap = workingRule.requiredStaffByDay || {};
  const dayOverride =
    perDayMap[String(dayOfWeek)] !== undefined && perDayMap[String(dayOfWeek)] !== null
      ? perDayMap[String(dayOfWeek)]
      : perDayMap[dayOfWeek];

  const requiredStaff =
    typeof dayOverride === 'number' ? dayOverride : workingRule.minimumStaffRequired ?? 1;

  return {
    isOperational: requiredStaff > 0,
    requiredStaff,
    reason: requiredStaff > 0 ? 'OPERATIONAL' : 'ZERO_STAFF_REQUIRED',
    shift: {
      startTime: workingRule.shiftStartTime,
      endTime: workingRule.shiftEndTime,
    },
  };
}
