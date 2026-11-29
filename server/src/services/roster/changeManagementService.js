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
  LEAVE_TYPES,
  ROSTER_ENTRY_STATUSES,
  ROSTER_STATUSES,
} from '../../utils/constants.js';
import {
  doDatedShiftsOverlap,
  formatDateKey,
  isDateInRange,
  toUtcMidnight,
} from '../../utils/dateUtils.js';
import { evaluateEmployeeAvailability } from './availabilityChecker.js';
import { evaluateWorkingRuleForDate } from './coverageChecker.js';
import { revalidateRosterById } from '../conflictService.js';

/**
 * Returns chronological RosterAuditLog entries for a monthly roster.
 */
export async function getRosterAuditLogs(rosterId, { limit = 50 } = {}) {
  const roster = await Roster.findById(rosterId).select('_id month year status').lean();
  if (!roster) throw new ApiError(404, 'Roster not found');

  const logs = await RosterAuditLog.find({ rosterId })
    .populate('performedBy', 'name email role')
    .populate('affectedEmployeeId', 'fullName employeeCode')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return { roster, logs };
}

/**
 * Ranks conflict-free replacement candidates for a specific (date, brandId, processId, shift).
 * Prioritizes employees already assigned to (brandId, processId), then skill-matched employees.
 */
function findEligibleBackupsForEntry({
  entry,
  leaveEmployeeId,
  employees,
  processes,
  assignments,
  approvedLeaves,
  holidays,
  allEntries,
}) {
  const targetDate = toUtcMidnight(entry.date);
  const bId = entry.brandId ? String(entry.brandId?._id || entry.brandId) : null;
  const pId = entry.processId ? String(entry.processId?._id || entry.processId) : null;
  const proc = processes.find((p) => String(p._id) === pId);
  const requiredSkill = proc?.processCode ? String(proc.processCode).toUpperCase() : null;

  const assignedSet = new Set(
    assignments
      .filter(
        (a) =>
          a.isActive &&
          String(a.brandId) === bId &&
          String(a.processId) === pId &&
          isDateInRange(targetDate, a.startDate, a.endDate || null)
      )
      .map((a) => String(a.employeeId))
  );

  const candidates = [];
  for (const emp of employees) {
    const eid = String(emp._id);
    if (eid === String(leaveEmployeeId)) continue;
    if (!emp.isActive) continue;

    const isDirectlyAssigned = assignedSet.has(eid);
    const hasSkill = !requiredSkill || (emp.skills || []).includes(requiredSkill);
    if (!isDirectlyAssigned && !hasSkill) continue;

    const avail = evaluateEmployeeAvailability(emp, targetDate, {
      approvedLeaves,
      holidays,
    });
    if (!avail.available) continue;

    const empWorking = allEntries.filter(
      (e) =>
        String(e.employeeId?._id || e.employeeId) === eid &&
        e.status === ROSTER_ENTRY_STATUSES.WORKING
    );

    const hasShiftOverlap =
      entry.shift?.startTime &&
      entry.shift?.endTime &&
      empWorking.some(
        (we) =>
          we.shift?.startTime &&
          we.shift?.endTime &&
          doDatedShiftsOverlap(
            targetDate,
            entry.shift.startTime,
            entry.shift.endTime,
            we.date,
            we.shift.startTime,
            we.shift.endTime
          )
      );

    if (hasShiftOverlap) continue;

    candidates.push({
      _id: emp._id,
      fullName: emp.fullName,
      employeeCode: emp.employeeCode,
      isDirectlyAssigned,
      skills: emp.skills || [],
      matchReason: isDirectlyAssigned
        ? 'Assigned to this Brand & Process'
        : `Skill match (${requiredSkill})`,
    });
  }

  candidates.sort((a, b) => Number(b.isDirectlyAssigned) - Number(a.isDirectlyAssigned));
  return candidates;
}

/**
 * Inspects entries marked needsRevalidation=true, evaluates Brand/Process rules,
 * and returns each impacted shift alongside conflict-free replacement candidates.
 */
export async function getRevalidationPlan(rosterId) {
  const roster = await Roster.findById(rosterId)
    .populate('entries.employeeId', 'fullName employeeCode')
    .populate('entries.brandId', 'brandName brandCode')
    .populate('entries.processId', 'processName processCode')
    .lean();
  if (!roster) throw new ApiError(404, 'Roster not found');

  const flaggedEntries = roster.entries.filter((e) => e.needsRevalidation);
  if (flaggedEntries.length === 0) {
    return { rosterId: roster._id, status: roster.status, impactedItems: [] };
  }

  const monthStart = new Date(Date.UTC(roster.year, roster.month - 1, 1, 0, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(roster.year, roster.month, 0, 0, 0, 0, 0));

  const [employees, processes, workingRules, assignments, approvedLeaves, holidays] =
    await Promise.all([
      Employee.find({}).lean(),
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

  const impactedItems = flaggedEntries.map((entry) => {
    const empId = entry.employeeId?._id || entry.employeeId;
    const bId = entry.brandId?._id || entry.brandId;
    const pId = entry.processId?._id || entry.processId;

    const rule = workingRules.find(
      (r) => String(r.brandId) === String(bId) && String(r.processId) === String(pId)
    );
    const ruleEval = rule
      ? evaluateWorkingRuleForDate(rule, entry.date, holidays)
      : { isOperational: true, requiredStaff: 1 };

    const matchingLeave = approvedLeaves.find(
      (l) =>
        String(l.employeeId) === String(empId) &&
        isDateInRange(entry.date, l.startDate, l.endDate)
    );

    const suggestedBackups = ruleEval.isOperational
      ? findEligibleBackupsForEntry({
          entry,
          leaveEmployeeId: empId,
          employees,
          processes,
          assignments,
          approvedLeaves,
          holidays,
          allEntries: roster.entries,
        })
      : [];

    return {
      entryId: entry._id,
      date: formatDateKey(entry.date),
      employee: entry.employeeId,
      brand: entry.brandId,
      process: entry.processId,
      shift: entry.shift,
      leaveType: matchingLeave?.leaveType || LEAVE_TYPES.PLANNED_LEAVE,
      ruleStillOperational: ruleEval.isOperational,
      requiredStaff: ruleEval.requiredStaff,
      suggestedBackups,
    };
  });

  return {
    rosterId: roster._id,
    status: roster.status,
    impactedItems,
  };
}

/**
 * Targeted revalidation of a single impacted entry (preserving all unrelated entries):
 * 1. Converts the affected employee's entry to LEAVE or COMP_OFF and clears needsRevalidation.
 * 2. Assigns the chosen replacement (or auto-picks best available backup if requested).
 * 3. Re-runs full conflict detection so any uncovered gap is flagged explicitly.
 */
export async function applyTargetedRevalidation({
  rosterId,
  entryId,
  replacementEmployeeId = null,
  autoAssignBestBackup = false,
  allowPublishedEdit = false,
  reason = '',
  actorUser,
}) {
  const roster = await Roster.findById(rosterId);
  if (!roster) throw new ApiError(404, 'Roster not found');

  if (roster.status === ROSTER_STATUSES.PUBLISHED && !allowPublishedEdit) {
    throw new ApiError(
      409,
      'Roster is PUBLISHED. Explicit authorization (allowPublishedEdit) or unlocking to DRAFT is required before modifying.'
    );
  }

  const targetEntry = roster.entries.id(entryId);
  if (!targetEntry) throw new ApiError(404, 'Target roster entry not found');

  const monthStart = new Date(Date.UTC(roster.year, roster.month - 1, 1, 0, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(roster.year, roster.month, 0, 0, 0, 0, 0));

  const [employees, processes, assignments, approvedLeaves, holidays] =
    await Promise.all([
      Employee.find({}).lean(),
      Process.find({}).lean(),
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

  const affectedEmpId = String(targetEntry.employeeId);
  const targetDate = toUtcMidnight(targetEntry.date);
  const targetDateKey = formatDateKey(targetDate);
  const originalBrandId = targetEntry.brandId;
  const originalProcessId = targetEntry.processId;
  const originalShift = targetEntry.shift
    ? { startTime: targetEntry.shift.startTime, endTime: targetEntry.shift.endTime }
    : { startTime: '09:00', endTime: '18:00' };

  const matchingLeave = approvedLeaves.find(
    (l) =>
      String(l.employeeId) === affectedEmpId &&
      isDateInRange(targetDate, l.startDate, l.endDate)
  );

  const newStatus =
    matchingLeave?.leaveType === LEAVE_TYPES.COMP_OFF
      ? ROSTER_ENTRY_STATUSES.COMP_OFF
      : ROSTER_ENTRY_STATUSES.LEAVE;

  // Determine backup replacement if requested
  let chosenBackupId = replacementEmployeeId;
  if (!chosenBackupId && autoAssignBestBackup && originalBrandId && originalProcessId) {
    const backups = findEligibleBackupsForEntry({
      entry: targetEntry,
      leaveEmployeeId: affectedEmpId,
      employees,
      processes,
      assignments,
      approvedLeaves,
      holidays,
      allEntries: roster.entries,
    });
    if (backups.length > 0) {
      chosenBackupId = String(backups[0]._id);
    }
  }

  // Update affected employee's entry in place (preserving unrelated entries)
  const previousSnapshot = {
    employeeId: targetEntry.employeeId,
    date: targetDateKey,
    status: targetEntry.status,
    brandId: originalBrandId,
    processId: originalProcessId,
  };

  targetEntry.status = newStatus;
  targetEntry.brandId = null;
  targetEntry.processId = null;
  targetEntry.shift = { startTime: '', endTime: '' };
  targetEntry.assignmentId = null;
  targetEntry.needsRevalidation = false;
  targetEntry.isManuallyEdited = true;

  // Remove any other WORKING entries for that employee on that approved leave day if flagged
  for (const e of roster.entries) {
    if (
      String(e._id) !== String(targetEntry._id) &&
      String(e.employeeId) === affectedEmpId &&
      formatDateKey(e.date) === targetDateKey &&
      e.needsRevalidation
    ) {
      e.needsRevalidation = false;
    }
  }

  // Assign replacement employee if one was chosen/found
  if (chosenBackupId && originalBrandId && originalProcessId) {
    // Drop non-working placeholder on that date for replacement employee
    roster.entries = roster.entries.filter(
      (e) =>
        !(
          String(e.employeeId) === String(chosenBackupId) &&
          formatDateKey(e.date) === targetDateKey &&
          e.status !== ROSTER_ENTRY_STATUSES.WORKING
        )
    );

    const backupAssignment = assignments.find(
      (a) =>
        a.isActive &&
        String(a.employeeId) === String(chosenBackupId) &&
        String(a.brandId) === String(originalBrandId) &&
        String(a.processId) === String(originalProcessId) &&
        isDateInRange(targetDate, a.startDate, a.endDate || null)
    );

    roster.entries.push({
      employeeId: chosenBackupId,
      date: targetDate,
      brandId: originalBrandId,
      processId: originalProcessId,
      shift: originalShift,
      status: ROSTER_ENTRY_STATUSES.WORKING,
      assignmentId: backupAssignment ? backupAssignment._id : null,
      isManuallyEdited: true,
      needsRevalidation: false,
      overrideApproved: false,
      notes: 'Assigned via targeted leave revalidation',
    });
  }

  const anyRemainingRevalidation = roster.entries.some((e) => e.needsRevalidation);
  if (!anyRemainingRevalidation && roster.status === ROSTER_STATUSES.NEEDS_REVALIDATION) {
    roster.status = ROSTER_STATUSES.DRAFT;
  }

  await roster.save();

  // Mark matching LEAVE_CONFLICT resolved if employee is now marked LEAVE/COMP_OFF
  await Conflict.updateMany(
    {
      rosterId: roster._id,
      employeeId: affectedEmpId,
      date: targetDate,
      conflictType: 'LEAVE_CONFLICT',
    },
    {
      resolutionStatus: 'RESOLVED',
      resolvedBy: actorUser._id,
      resolvedAt: new Date(),
      resolutionNote: chosenBackupId
        ? `Revalidated: converted to ${newStatus} and backfilled replacement.`
        : `Revalidated: converted to ${newStatus}.`,
    }
  );

  // Re-run validation so any uncovered gap is updated cleanly
  const validation = await revalidateRosterById(roster._id, actorUser);

  await RosterAuditLog.create({
    rosterId: roster._id,
    action: AUDIT_ACTIONS.REVALIDATED,
    performedBy: actorUser._id,
    date: targetDate,
    affectedEmployeeId: affectedEmpId,
    previousState: previousSnapshot,
    newState: {
      status: newStatus,
      replacementEmployeeId: chosenBackupId || null,
    },
    reason:
      reason ||
      (chosenBackupId
        ? `Targeted revalidation on ${targetDateKey}: replaced with backup employee.`
        : `Targeted revalidation on ${targetDateKey}: marked ${newStatus} (coverage re-checked).`),
  });

  return {
    revalidatedDate: targetDateKey,
    convertedStatus: newStatus,
    replacementAssigned: Boolean(chosenBackupId),
    replacementEmployeeId: chosenBackupId || null,
    validation,
  };
}
