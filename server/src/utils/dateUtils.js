/**
 * Normalizes a Date or ISO date string to UTC midnight (00:00:00.000Z)
 * so calendar comparisons never drift across server/client timezones.
 * @param {Date|string} input
 * @returns {Date}
 */
export function toUtcMidnight(input) {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    const [y, m, d] = input.trim().split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid date value: ${input}`);
  }
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0)
  );
}

/**
 * Formats a Date into canonical YYYY-MM-DD (UTC).
 * @param {Date|string} input
 * @returns {string}
 */
export function formatDateKey(input) {
  const d = toUtcMidnight(input);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns an array of UTC midnight Date objects for every day in a month (1-12).
 * @param {number} year
 * @param {number} month 1..12
 * @returns {Date[]}
 */
export function getDaysInMonth(year, month) {
  const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = [];
  for (let day = 1; day <= totalDays; day += 1) {
    days.push(new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0)));
  }
  return days;
}

/**
 * Returns UTC day of week (0 = Sunday .. 6 = Saturday).
 * @param {Date|string} input
 * @returns {number}
 */
export function getDayOfWeekUtc(input) {
  return toUtcMidnight(input).getUTCDay();
}

/**
 * Checks whether a target date falls inclusively within [startDate, endDate] (null endDate = open-ended).
 * @param {Date|string} targetDate
 * @param {Date|string} startDate
 * @param {Date|string|null|undefined} endDate
 * @returns {boolean}
 */
export function isDateInRange(targetDate, startDate, endDate = null) {
  const target = toUtcMidnight(targetDate).getTime();
  const start = toUtcMidnight(startDate).getTime();
  if (target < start) return false;
  if (!endDate) return true;
  const end = toUtcMidnight(endDate).getTime();
  return target <= end;
}

/**
 * Checks whether two date ranges [startA, endA] and [startB, endB] overlap (null end = infinity).
 */
export function doDateRangesOverlap(startA, endA, startB, endB) {
  const sA = toUtcMidnight(startA).getTime();
  const eA = endA ? toUtcMidnight(endA).getTime() : Number.POSITIVE_INFINITY;
  const sB = toUtcMidnight(startB).getTime();
  const eB = endB ? toUtcMidnight(endB).getTime() : Number.POSITIVE_INFINITY;
  return sA <= eB && sB <= eA;
}

/**
 * Converts "HH:mm" into total minutes from midnight.
 * Supports overnight shifts cleanly when comparing intervals.
 * @param {string} hhmm
 * @returns {number}
 */
export function parseTimeToMinutes(hhmm) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) {
    throw new Error(`Invalid HH:mm time format: ${hhmm}`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Checks whether two daily shift windows starting on the same date overlap.
 */
export function doTimeRangesOverlap(startA, endA, startB, endB) {
  const sA = parseTimeToMinutes(startA);
  let eA = parseTimeToMinutes(endA);
  if (eA <= sA) eA += 24 * 60;

  const sB = parseTimeToMinutes(startB);
  let eB = parseTimeToMinutes(endB);
  if (eB <= sB) eB += 24 * 60;

  return sA < eB && sB < eA;
}

/**
 * Checks whether two shifts on explicit calendar dates overlap in real time
 * (e.g. an overnight shift on Dec 15 22:00-06:00 overlapping Dec 16 04:00-10:00).
 */
export function doDatedShiftsOverlap(dateA, startA, endA, dateB, startB, endB) {
  const baseA = toUtcMidnight(dateA).getTime();
  const sA = baseA + parseTimeToMinutes(startA) * 60 * 1000;
  let eAMin = parseTimeToMinutes(endA);
  if (eAMin <= parseTimeToMinutes(startA)) eAMin += 24 * 60;
  const eA = baseA + eAMin * 60 * 1000;

  const baseB = toUtcMidnight(dateB).getTime();
  const sB = baseB + parseTimeToMinutes(startB) * 60 * 1000;
  let eBMin = parseTimeToMinutes(endB);
  if (eBMin <= parseTimeToMinutes(startB)) eBMin += 24 * 60;
  const eB = baseB + eBMin * 60 * 1000;

  return sA < eB && sB < eA;
}
