import { getDayOfWeekUtc } from '../../utils/dateUtils.js';

/**
 * Deterministic scoring function ranking eligible candidates for a shift.
 * Higher score = higher selection priority.
 */
export function scoreCandidate({
  employee,
  assignment,
  date,
  monthWorkCount = 0,
  consecutiveWorkDays = 0,
  workedBrandYesterday = false,
}) {
  let score = 0;

  if (assignment.isPrimary) score += 40;

  const priority = assignment.priority || 1;
  score += Math.max(0, 25 - (priority - 1) * 5);

  score += ((assignment.allocationPercentage ?? 100) / 100) * 20;

  // Balance monthly workload across eligible employees
  score -= monthWorkCount * 3;

  // Discourage excessive consecutive days without rest
  const maxConsec = employee.preferences?.maxConsecutiveWorkingDays || 6;
  score -= consecutiveWorkDays * 4;
  if (consecutiveWorkDays >= maxConsec) {
    score -= 30;
  }

  // Respect preferred weekly offs when feasible
  const dayOfWeek = getDayOfWeekUtc(date);
  if ((employee.preferences?.preferredWeeklyOffs || []).includes(dayOfWeek)) {
    score -= 15;
  }

  // Gentle continuity bonus when healthy
  if (workedBrandYesterday && consecutiveWorkDays < maxConsec) {
    score += 5;
  }

  return Number(score.toFixed(2));
}
