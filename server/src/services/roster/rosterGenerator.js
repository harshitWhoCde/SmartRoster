import {
  Assignment,
  Brand,
  Conflict,
  Employee,
  Holiday,
  Leave,
  Process,
  Roster,
  RosterAuditLog,
  WorkingRule,
} from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  AUDIT_ACTIONS,
  LEAVE_STATUSES,
  ROSTER_ENTRY_STATUSES,
  ROSTER_STATUSES,
} from '../../utils/constants.js';
import {
  formatDateKey,
  getDaysInMonth,
  isDateInRange,
} from '../../utils/dateUtils.js';
import { evaluateEmployeeAvailability } from './availabilityChecker.js';
import { evaluateWorkingRuleForDate } from './coverageChecker.js';
import { validateCandidateAssignment } from './constraintValidator.js';
import { scoreCandidate } from './rosterScoring.js';
import { detectRosterConflicts } from './conflictDetector.js';

/**
 * Pure 10-step deterministic monthly schedule builder.
 * Separated from Mongoose writes so the algorithm can be thoroughly unit-tested in-memory.
 */
export function buildMonthlySchedulePlan({
  month,
  year,
  employees = [],
  brands = [],
  processes = [],
  workingRules = [],
  assignments = [],
  approvedLeaves = [],
  holidays = [],
  manualLockedEntries = [],
}) {
  const days = getDaysInMonth(year, month);
  const activeEmployees = employees.filter((e) => e.isActive);
  const employeeMap = new Map(activeEmployees.map((e) => [String(e._id), e]));
  const brandMap = new Map(brands.map((b) => [String(b._id), b]));
  const processMap = new Map(processes.map((p) => [String(p._id), p]));

  const entries = [];
  const monthWorkCount = new Map(); // empId -> number
  const consecutiveWorkDays = new Map(); // empId -> number
  const lastWorkedBrand = new Map(); // empId -> Set(brandId)
  const workingEntriesByEmployee = new Map(); // empId -> array of WORKING entries

  // Index manual locked entries by dateKey
  const lockedByDate = new Map();
  for (const locked of manualLockedEntries) {
    const dk = formatDateKey(locked.date);
    if (!lockedByDate.has(dk)) lockedByDate.set(dk, []);
    lockedByDate.get(dk).push({ ...locked });
  }

  for (const date of days) {
    const dateKey = formatDateKey(date);
    const workingEmployeesToday = new Set();
    const todayEntriesBySlice = new Map(); // `${bId}|${pId}` -> count

    // Preserve locked manual edits for this date first
    const lockedToday = lockedByDate.get(dateKey) || [];
    for (const locked of lockedToday) {
      entries.push(locked);
      const empId = String(locked.employeeId?._id || locked.employeeId);
      if (locked.status === ROSTER_ENTRY_STATUSES.WORKING) {
        workingEmployeesToday.add(empId);
        if (!workingEntriesByEmployee.has(empId)) workingEntriesByEmployee.set(empId, []);
        workingEntriesByEmployee.get(empId).push(locked);
        monthWorkCount.set(empId, (monthWorkCount.get(empId) || 0) + 1);
        if (locked.brandId && locked.processId) {
          const sk = `${String(locked.brandId)}|${String(locked.processId)}`;
          todayEntriesBySlice.set(sk, (todayEntriesBySlice.get(sk) || 0) + 1);
        }
      }
    }

    // Step 1: Determine operational (Brand, Process) demands for this date
    const operationalDemands = [];
    for (const rule of workingRules) {
      const bId = String(rule.brandId?._id || rule.brandId);
      const pId = String(rule.processId?._id || rule.processId);
      const brand = brandMap.get(bId);
      const proc = processMap.get(pId);
      if (brand && !brand.isActive) continue;
      if (proc && !proc.isActive) continue;

      const evalRule = evaluateWorkingRuleForDate(rule, date, holidays);
      if (!evalRule.isOperational) continue;

      // Step 2: Find active assignments valid on this date for (Brand, Process)
      const matchingAssignments = assignments.filter(
        (a) =>
          a.isActive &&
          String(a.brandId?._id || a.brandId) === bId &&
          String(a.processId?._id || a.processId) === pId &&
          isDateInRange(date, a.startDate, a.endDate || null)
      );

      operationalDemands.push({
        rule,
        brandId: bId,
        processId: pId,
        requiredStaff: evalRule.requiredStaff,
        shift: evalRule.shift,
        matchingAssignments,
      });
    }

    // Prioritize scarcest requirements (fewest eligible employees) first
    operationalDemands.sort((a, b) => {
      if (a.matchingAssignments.length !== b.matchingAssignments.length) {
        return a.matchingAssignments.length - b.matchingAssignments.length;
      }
      return b.requiredStaff - a.requiredStaff;
    });

    // Step 3-8: Evaluate availability, constraints, score, and assign
    for (const demand of operationalDemands) {
      const sliceKey = `${demand.brandId}|${demand.processId}`;
      let filled = todayEntriesBySlice.get(sliceKey) || 0;
      if (filled >= demand.requiredStaff) continue;

      const scoredCandidates = [];
      for (const assignment of demand.matchingAssignments) {
        const empId = String(assignment.employeeId?._id || assignment.employeeId);
        const employee = employeeMap.get(empId);
        if (!employee) continue;

        // Skip if employee already locked to a non-working manual status today
        const lockedNonWorking = lockedToday.some(
          (l) =>
            String(l.employeeId?._id || l.employeeId) === empId &&
            l.status !== ROSTER_ENTRY_STATUSES.WORKING
        );
        if (lockedNonWorking) continue;

        // Skip if employee already assigned this exact slice today
        const alreadyInSlice = entries.some(
          (e) =>
            String(e.employeeId) === empId &&
            formatDateKey(e.date) === dateKey &&
            String(e.brandId) === demand.brandId &&
            String(e.processId) === demand.processId
        );
        if (alreadyInSlice) continue;

        const avail = evaluateEmployeeAvailability(employee, date, {
          approvedLeaves,
          holidays,
        });
        if (!avail.available) continue;

        const empExistingWorking = (workingEntriesByEmployee.get(empId) || []).filter(
          (e) => {
            const diffDays = Math.abs(
              (date.getTime() - new Date(e.date).getTime()) / (1000 * 60 * 60 * 24)
            );
            return diffDays <= 1;
          }
        );

        const constraintCheck = validateCandidateAssignment({
          employee,
          assignment,
          date,
          shift: demand.shift,
          existingWorkingEntries: empExistingWorking,
          approvedLeaves,
        });
        if (!constraintCheck.valid) continue;

        const score = scoreCandidate({
          employee,
          assignment,
          date,
          monthWorkCount: monthWorkCount.get(empId) || 0,
          consecutiveWorkDays: consecutiveWorkDays.get(empId) || 0,
          workedBrandYesterday: lastWorkedBrand.get(empId)?.has(demand.brandId) || false,
        });

        scoredCandidates.push({ employee, assignment, score });
      }

      scoredCandidates.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return String(a.employee.employeeCode).localeCompare(
          String(b.employee.employeeCode)
        );
      });

      for (const candidate of scoredCandidates) {
        if (filled >= demand.requiredStaff) break;
        const empId = String(candidate.employee._id);

        const entry = {
          employeeId: candidate.employee._id,
          date,
          brandId: demand.brandId,
          processId: demand.processId,
          shift: { ...demand.shift },
          status: ROSTER_ENTRY_STATUSES.WORKING,
          assignmentId: candidate.assignment._id,
          isManuallyEdited: false,
          needsRevalidation: false,
          overrideApproved: false,
        };

        entries.push(entry);
        filled += 1;
        todayEntriesBySlice.set(sliceKey, filled);
        workingEmployeesToday.add(empId);

        if (!workingEntriesByEmployee.has(empId)) workingEntriesByEmployee.set(empId, []);
        workingEntriesByEmployee.get(empId).push(entry);
        monthWorkCount.set(empId, (monthWorkCount.get(empId) || 0) + 1);
      }
    }

    // Assign deterministic non-working status for employees not scheduled WORKING today
    const brandsWorkingTodayByEmp = new Map();
    for (const e of entries) {
      if (formatDateKey(e.date) === dateKey && e.status === ROSTER_ENTRY_STATUSES.WORKING) {
        const eid = String(e.employeeId);
        if (!brandsWorkingTodayByEmp.has(eid)) brandsWorkingTodayByEmp.set(eid, new Set());
        if (e.brandId) brandsWorkingTodayByEmp.get(eid).add(String(e.brandId));
      }
    }

    for (const emp of activeEmployees) {
      const empId = String(emp._id);
      if (workingEmployeesToday.has(empId)) {
        consecutiveWorkDays.set(empId, (consecutiveWorkDays.get(empId) || 0) + 1);
        lastWorkedBrand.set(empId, brandsWorkingTodayByEmp.get(empId) || new Set());
        continue;
      }

      consecutiveWorkDays.set(empId, 0);
      lastWorkedBrand.set(empId, new Set());

      const alreadyHasLockedEntry = lockedToday.some(
        (l) => String(l.employeeId?._id || l.employeeId) === empId
      );
      if (alreadyHasLockedEntry) continue;

      const avail = evaluateEmployeeAvailability(emp, date, {
        approvedLeaves,
        holidays,
      });

      entries.push({
        employeeId: emp._id,
        date,
        brandId: null,
        processId: null,
        shift: { startTime: '', endTime: '' },
        status: avail.nonWorkingStatus || ROSTER_ENTRY_STATUSES.NOT_REQUIRED,
        assignmentId: null,
        isManuallyEdited: false,
        needsRevalidation: false,
        overrideApproved: false,
      });
    }
  }

  // Step 9: Validate full month and detect all conflicts
  const { conflicts, summary } = detectRosterConflicts({
    month,
    year,
    entries,
    employees,
    brands,
    processes,
    workingRules,
    assignments,
    approvedLeaves,
    holidays,
  });

  return { entries, conflicts, summary };
}

/**
 * Generates (or regenerates) a monthly roster, saves draft + conflicts + audit log.
 */
export async function generateMonthlyRoster({
  month,
  year,
  regenerate = false,
  preserveManualEdits = true,
  generatedBy,
}) {
  const existingRoster = await Roster.findOne({ month, year });

  if (existingRoster) {
    if (existingRoster.status === ROSTER_STATUSES.PUBLISHED) {
      throw new ApiError(
        409,
        `Roster for ${month}/${year} is already PUBLISHED. Unpublish or edit entries individually instead of overwriting.`
      );
    }
    if (!regenerate) {
      throw new ApiError(
        409,
        `A draft roster already exists for ${month}/${year}. Enable "Regenerate existing draft" to rebuild.`
      );
    }
  }

  const monthStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(year, month, 0, 0, 0, 0, 0));

  const [
    employees,
    brands,
    processes,
    workingRules,
    assignments,
    approvedLeaves,
    holidays,
  ] = await Promise.all([
    Employee.find({}).lean(),
    Brand.find({}).lean(),
    Process.find({}).lean(),
    WorkingRule.find({ isActive: true }).lean(),
    Assignment.find({ isActive: true }).lean(),
    Leave.find({
      status: LEAVE_STATUSES.APPROVED,
      startDate: { $lte: monthEnd },
      endDate: { $gte: monthStart },
    }).lean(),
    Holiday.find({
      isActive: true,
      date: { $gte: monthStart, $lte: monthEnd },
    }).lean(),
  ]);

  const manualLockedEntries =
    existingRoster && preserveManualEdits
      ? existingRoster.entries
          .filter((e) => e.isManuallyEdited)
          .map((e) => (typeof e.toObject === 'function' ? e.toObject() : e))
      : [];

  const { entries, conflicts, summary } = buildMonthlySchedulePlan({
    month,
    year,
    employees,
    brands,
    processes,
    workingRules,
    assignments,
    approvedLeaves,
    holidays,
    manualLockedEntries,
  });

  let rosterDoc;
  if (existingRoster) {
    existingRoster.entries = entries;
    existingRoster.summary = summary;
    existingRoster.status = ROSTER_STATUSES.DRAFT;
    existingRoster.generatedBy = generatedBy;
    existingRoster.generatedAt = new Date();
    rosterDoc = await existingRoster.save();

    await Conflict.deleteMany({ rosterId: rosterDoc._id });
  } else {
    rosterDoc = await Roster.create({
      month,
      year,
      status: ROSTER_STATUSES.DRAFT,
      generatedBy,
      generatedAt: new Date(),
      entries,
      summary,
    });
  }

  if (conflicts.length > 0) {
    await Conflict.insertMany(
      conflicts.map((c) => ({ ...c, rosterId: rosterDoc._id }))
    );
  }

  await RosterAuditLog.create({
    rosterId: rosterDoc._id,
    action: existingRoster ? AUDIT_ACTIONS.PARTIAL_REGEN : AUDIT_ACTIONS.GENERATED,
    performedBy: generatedBy,
    newState: {
      month,
      year,
      totalEntries: summary.totalEntries,
      openConflictsCount: summary.openConflictsCount,
      coveragePercentage: summary.coveragePercentage,
      preservedManualEdits: manualLockedEntries.length,
    },
    reason: existingRoster
      ? `Regenerated draft roster (${manualLockedEntries.length} manual edit(s) preserved).`
      : 'Generated initial monthly draft roster.',
  });

  return {
    roster: rosterDoc,
    conflictsCount: conflicts.length,
    summary,
  };
}
