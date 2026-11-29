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
  CONFLICT_RESOLUTION_STATUSES,
  LEAVE_STATUSES,
  ROSTER_ENTRY_STATUSES,
  ROSTER_STATUSES,
} from '../../utils/constants.js';
import { formatDateKey, isDateInRange, toUtcMidnight } from '../../utils/dateUtils.js';
import { detectRosterConflicts } from './conflictDetector.js';
import { evaluateWorkingRuleForDate } from './coverageChecker.js';

function conflictSig(c) {
  return [
    c.conflictType,
    formatDateKey(c.date),
    c.brandId ? String(c.brandId?._id || c.brandId) : 'NONE',
    c.processId ? String(c.processId?._id || c.processId) : 'NONE',
    c.employeeId ? String(c.employeeId?._id || c.employeeId) : 'NONE',
  ].join('|');
}

/**
 * Validates (commit=false) or applies (commit=true) a targeted manual roster entry edit.
 * Recalculates employee overlaps, affected process & brand coverage, and conflict diffs
 * without regenerating unrelated days of the month.
 */
export async function editRosterEntry({
  rosterId,
  entryId = null,
  employeeId,
  date,
  status,
  brandId = null,
  processId = null,
  shift = { startTime: '', endTime: '' },
  overrideApproved = false,
  notes = '',
  reason = '',
  allowPublishedEdit = false,
  commit = false,
  actorUser,
}) {
  const roster = await Roster.findById(rosterId);
  if (!roster) throw new ApiError(404, 'Roster not found');

  if (roster.status === ROSTER_STATUSES.PUBLISHED && !allowPublishedEdit) {
    throw new ApiError(
      409,
      'This roster is PUBLISHED. Unlock it to DRAFT or explicitly authorize a published edit.'
    );
  }

  const targetDate = toUtcMidnight(date);
  const targetDateKey = formatDateKey(targetDate);

  if (
    targetDate.getUTCMonth() + 1 !== roster.month ||
    targetDate.getUTCFullYear() !== roster.year
  ) {
    throw new ApiError(
      400,
      `Date ${targetDateKey} does not belong to roster ${roster.month}/${roster.year}`
    );
  }

  if (status === ROSTER_ENTRY_STATUSES.WORKING) {
    if (!brandId || !processId) {
      throw new ApiError(400, 'Brand and Process are required when status is WORKING');
    }
    if (!shift?.startTime || !shift?.endTime || shift.startTime === shift.endTime) {
      throw new ApiError(400, 'Valid shift start and end times are required for WORKING status');
    }
  }

  const monthStart = new Date(Date.UTC(roster.year, roster.month - 1, 1, 0, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(roster.year, roster.month, 0, 0, 0, 0, 0));

  const [
    employees,
    brands,
    processes,
    workingRules,
    assignments,
    approvedLeaves,
    holidays,
    existingConflicts,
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
    Conflict.find({ rosterId: roster._id }).lean(),
  ]);

  const plainEntries = roster.entries.map((e) =>
    typeof e.toObject === 'function' ? { ...e.toObject() } : { ...e }
  );

  // Compute baseline conflicts for comparison
  const beforeValidation = detectRosterConflicts({
    month: roster.month,
    year: roster.year,
    entries: plainEntries,
    employees,
    brands,
    processes,
    workingRules,
    assignments,
    approvedLeaves,
    holidays,
  });

  // Match active assignment if working
  let matchedAssignmentId = null;
  if (status === ROSTER_ENTRY_STATUSES.WORKING) {
    const match = assignments.find(
      (a) =>
        String(a.employeeId) === String(employeeId) &&
        String(a.brandId) === String(brandId) &&
        String(a.processId) === String(processId) &&
        isDateInRange(targetDate, a.startDate, a.endDate || null)
    );
    matchedAssignmentId = match ? match._id : null;
  }

  // Clone and apply targeted change
  const updatedEntries = plainEntries.map((e) => ({ ...e }));
  let targetIndex = -1;
  if (entryId) {
    targetIndex = updatedEntries.findIndex((e) => String(e._id) === String(entryId));
  }
  if (targetIndex === -1) {
    // Replace a non-working placeholder on that date, or same brand+process entry
    targetIndex = updatedEntries.findIndex(
      (e) =>
        String(e.employeeId) === String(employeeId) &&
        formatDateKey(e.date) === targetDateKey &&
        (e.status !== ROSTER_ENTRY_STATUSES.WORKING ||
          (String(e.brandId) === String(brandId) &&
            String(e.processId) === String(processId)))
    );
  }

  const previousEntry = targetIndex >= 0 ? { ...updatedEntries[targetIndex] } : null;

  const nextEntry = {
    ...(previousEntry?._id ? { _id: previousEntry._id } : {}),
    employeeId,
    date: targetDate,
    brandId: status === ROSTER_ENTRY_STATUSES.WORKING ? brandId : null,
    processId: status === ROSTER_ENTRY_STATUSES.WORKING ? processId : null,
    shift:
      status === ROSTER_ENTRY_STATUSES.WORKING
        ? { startTime: shift.startTime, endTime: shift.endTime }
        : { startTime: '', endTime: '' },
    status,
    assignmentId: matchedAssignmentId,
    isManuallyEdited: true,
    needsRevalidation: false,
    overrideApproved: Boolean(overrideApproved),
    notes: notes || '',
  };

  if (targetIndex >= 0) {
    updatedEntries[targetIndex] = nextEntry;
  } else {
    updatedEntries.push(nextEntry);
  }

  // Check if duplicate (employeeId, date, brandId, processId) would occur when adding a second shift
  const dupCheck = new Set();
  for (const e of updatedEntries) {
    if (formatDateKey(e.date) !== targetDateKey) continue;
    if (String(e.employeeId) !== String(employeeId)) continue;
    const key = [
      String(e.employeeId),
      targetDateKey,
      e.brandId ? String(e.brandId) : 'NONE',
      e.processId ? String(e.processId) : 'NONE',
    ].join('|');
    if (dupCheck.has(key)) {
      throw new ApiError(
        409,
        'An entry for this Employee, Date, Brand, and Process already exists.'
      );
    }
    dupCheck.add(key);
  }

  // If employee now has a WORKING shift on targetDate, drop any leftover non-working placeholder on targetDate
  const cleanedEntries = updatedEntries.filter((e) => {
    if (
      String(e.employeeId) === String(employeeId) &&
      formatDateKey(e.date) === targetDateKey &&
      status === ROSTER_ENTRY_STATUSES.WORKING &&
      e.status !== ROSTER_ENTRY_STATUSES.WORKING
    ) {
      return false;
    }
    return true;
  });

  // Run targeted validation
  const afterValidation = detectRosterConflicts({
    month: roster.month,
    year: roster.year,
    entries: cleanedEntries,
    employees,
    brands,
    processes,
    workingRules,
    assignments,
    approvedLeaves,
    holidays,
  });

  // Compute conflict diffs (focused on targetDate and nearby overnight date)
  const beforeSigs = new Set(beforeValidation.conflicts.map(conflictSig));
  const afterSigs = new Set(afterValidation.conflicts.map(conflictSig));

  const newlyCreatedConflicts = afterValidation.conflicts.filter(
    (c) => !beforeSigs.has(conflictSig(c))
  );
  const resolvedConflicts = beforeValidation.conflicts.filter(
    (c) => !afterSigs.has(conflictSig(c))
  );

  // Affected employee's other entries on targetDate
  const brandMap = new Map(brands.map((b) => [String(b._id), b.brandName]));
  const processMap = new Map(processes.map((p) => [String(p._id), p.processName]));

  const employeeEntriesOnDate = cleanedEntries
    .filter(
      (e) =>
        String(e.employeeId) === String(employeeId) &&
        formatDateKey(e.date) === targetDateKey
    )
    .map((e) => ({
      status: e.status,
      brandName: e.brandId ? brandMap.get(String(e.brandId)) : null,
      processName: e.processId ? processMap.get(String(e.processId)) : null,
      shift: e.shift,
    }));

  // Recalculate affected brand & process coverage on targetDate
  const affectedBrandIds = new Set(
    [brandId, previousEntry?.brandId].filter(Boolean).map(String)
  );
  const affectedBrandCoverage = [];
  for (const bId of affectedBrandIds) {
    const brandRules = workingRules.filter((r) => String(r.brandId) === bId);
    for (const rule of brandRules) {
      const pId = String(rule.processId);
      const evalRule = evaluateWorkingRuleForDate(rule, targetDate, holidays);
      if (!evalRule.isOperational) continue;
      const assignedCount = cleanedEntries.filter(
        (e) =>
          formatDateKey(e.date) === targetDateKey &&
          e.status === ROSTER_ENTRY_STATUSES.WORKING &&
          String(e.brandId) === bId &&
          String(e.processId) === pId
      ).length;
      affectedBrandCoverage.push({
        brandId: bId,
        brandName: brandMap.get(bId) || 'Brand',
        processId: pId,
        processName: processMap.get(pId) || 'Process',
        required: evalRule.requiredStaff,
        assigned: assignedCount,
        isMet: assignedCount >= evalRule.requiredStaff,
      });
    }
  }

  const impactReport = {
    date: targetDateKey,
    employeeEntriesOnDate,
    affectedBrandCoverage,
    newlyCreatedConflicts,
    resolvedConflicts,
    summary: afterValidation.summary,
  };

  if (!commit) {
    return {
      committed: false,
      proposedEntry: nextEntry,
      impact: impactReport,
    };
  }

  // Persist changes
  const preservedMetaBySig = new Map();
  for (const ec of existingConflicts) {
    if (
      ec.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN ||
      ec.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.ACKNOWLEDGED
    ) {
      preservedMetaBySig.set(conflictSig(ec), {
        resolutionStatus: ec.resolutionStatus,
        resolvedBy: ec.resolvedBy,
        resolvedAt: ec.resolvedAt,
        resolutionNote: ec.resolutionNote,
      });
    }
  }

  const mergedConflicts = afterValidation.conflicts.map((c) => {
    const preserved = preservedMetaBySig.get(conflictSig(c));
    return {
      ...c,
      rosterId: roster._id,
      ...(preserved ? preserved : {}),
    };
  });

  const openUnresolvedCount = mergedConflicts.filter(
    (c) =>
      c.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.OPEN ||
      c.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.ACKNOWLEDGED
  ).length;

  roster.entries = cleanedEntries;
  roster.summary = {
    ...afterValidation.summary,
    openConflictsCount: openUnresolvedCount,
  };
  await roster.save();

  await Conflict.deleteMany({ rosterId: roster._id });
  if (mergedConflicts.length > 0) {
    await Conflict.insertMany(mergedConflicts);
  }

  await RosterAuditLog.create({
    rosterId: roster._id,
    action: AUDIT_ACTIONS.MANUAL_EDIT,
    performedBy: actorUser._id,
    date: targetDate,
    affectedEmployeeId: employeeId,
    previousState: previousEntry,
    newState: nextEntry,
    reason: reason || `Manual roster edit on ${targetDateKey}`,
  });

  return {
    committed: true,
    impact: {
      ...impactReport,
      summary: roster.summary,
    },
  };
}
