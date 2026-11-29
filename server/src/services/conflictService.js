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
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import {
  AUDIT_ACTIONS,
  CONFLICT_RESOLUTION_STATUSES,
  CONFLICT_SEVERITIES,
  CONFLICT_TYPES,
  LEAVE_STATUSES,
  ROLES,
  ROSTER_STATUSES,
} from '../utils/constants.js';
import { formatDateKey } from '../utils/dateUtils.js';
import { detectRosterConflicts } from './roster/conflictDetector.js';

export const MANDATORY_BLOCKING_CONFLICT_TYPES = new Set([
  CONFLICT_TYPES.NO_COVERAGE,
  CONFLICT_TYPES.INSUFFICIENT_STAFFING,
  CONFLICT_TYPES.OVERLAPPING_SHIFTS,
  CONFLICT_TYPES.LEAVE_CONFLICT,
  CONFLICT_TYPES.INACTIVE_EMPLOYEE_ASSIGNED,
  CONFLICT_TYPES.EXPIRED_OR_INVALID_ASSIGNMENT,
  CONFLICT_TYPES.PROCESS_GAP_MULTI_BRAND,
]);

function conflictSignature(c) {
  return [
    c.conflictType,
    formatDateKey(c.date),
    c.brandId ? String(c.brandId?._id || c.brandId) : 'NONE',
    c.processId ? String(c.processId?._id || c.processId) : 'NONE',
    c.employeeId ? String(c.employeeId?._id || c.employeeId) : 'NONE',
  ].join('|');
}

export function isMandatoryBlockingConflict(conflict) {
  const unresolved =
    conflict.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.OPEN ||
    conflict.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.ACKNOWLEDGED;
  if (!unresolved) return false;
  return (
    conflict.severity === CONFLICT_SEVERITIES.CRITICAL ||
    MANDATORY_BLOCKING_CONFLICT_TYPES.has(conflict.conflictType)
  );
}

export async function listConflicts(query, user) {
  const {
    page = 1,
    limit = 25,
    rosterId,
    month,
    year,
    severity,
    conflictType,
    resolutionStatus,
    brandId,
  } = query;

  const filter = {};
  if (rosterId) filter.rosterId = rosterId;
  if (month) filter.month = month;
  if (year) filter.year = year;
  if (severity) filter.severity = severity;
  if (conflictType) filter.conflictType = conflictType;
  if (resolutionStatus) filter.resolutionStatus = resolutionStatus;
  if (brandId) filter.brandId = brandId;

  if (user.role === ROLES.POD_LEAD && user.employeeId?.podId) {
    const podEmployees = await Employee.find({ podId: user.employeeId.podId })
      .select('_id')
      .lean();
    const podEmpIds = podEmployees.map((e) => e._id);
    filter.$or = [{ employeeId: { $in: podEmpIds } }, { employeeId: null }];
  }

  const skip = (page - 1) * limit;
  const [items, total, openCount, criticalCount] = await Promise.all([
    Conflict.find(filter)
      .populate('brandId', 'brandName brandCode')
      .populate('processId', 'processName processCode')
      .populate('employeeId', 'fullName employeeCode podId')
      .populate('suggestedReplacementIds', 'fullName employeeCode')
      .populate('resolvedBy', 'name role')
      .sort({ resolutionStatus: 1, date: 1, severity: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Conflict.countDocuments(filter),
    Conflict.countDocuments({
      ...filter,
      resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
    }),
    Conflict.countDocuments({
      ...filter,
      severity: CONFLICT_SEVERITIES.CRITICAL,
      resolutionStatus: {
        $in: [
          CONFLICT_RESOLUTION_STATUSES.OPEN,
          CONFLICT_RESOLUTION_STATUSES.ACKNOWLEDGED,
        ],
      },
    }),
  ]);

  return {
    items,
    stats: {
      total,
      openCount,
      criticalUnresolvedCount: criticalCount,
    },
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function resolveConflict(conflictId, { resolutionStatus, resolutionNote }, user) {
  if (
    resolutionStatus === CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN &&
    user.role !== ROLES.ADMIN
  ) {
    throw new ApiError(403, 'Only Admins can override mandatory conflicts');
  }

  const conflict = await Conflict.findById(conflictId);
  if (!conflict) throw new ApiError(404, 'Conflict not found');

  const previousStatus = conflict.resolutionStatus;
  conflict.resolutionStatus = resolutionStatus;
  conflict.resolvedBy = user._id;
  conflict.resolvedAt = new Date();
  conflict.resolutionNote = resolutionNote || '';
  await conflict.save();

  // Recompute open conflicts count on parent roster
  const remainingOpen = await Conflict.countDocuments({
    rosterId: conflict.rosterId,
    resolutionStatus: {
      $in: [
        CONFLICT_RESOLUTION_STATUSES.OPEN,
        CONFLICT_RESOLUTION_STATUSES.ACKNOWLEDGED,
      ],
    },
  });

  await Roster.findByIdAndUpdate(conflict.rosterId, {
    'summary.openConflictsCount': remainingOpen,
  });

  await RosterAuditLog.create({
    rosterId: conflict.rosterId,
    action:
      resolutionStatus === CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN
        ? AUDIT_ACTIONS.CONFLICT_OVERRIDE
        : AUDIT_ACTIONS.CONFLICT_RESOLVED,
    performedBy: user._id,
    date: conflict.date,
    affectedEmployeeId: conflict.employeeId || null,
    previousState: { resolutionStatus: previousStatus },
    newState: { resolutionStatus, resolutionNote },
    reason: resolutionNote || `Conflict marked as ${resolutionStatus}`,
  });

  return Conflict.findById(conflict._id)
    .populate('brandId', 'brandName brandCode')
    .populate('processId', 'processName processCode')
    .populate('employeeId', 'fullName employeeCode')
    .populate('suggestedReplacementIds', 'fullName employeeCode')
    .populate('resolvedBy', 'name role')
    .lean();
}

/**
 * Re-runs full conflict detection on an existing Roster while preserving
 * explicit ADMIN overrides / acknowledgements for still-existing conflict signatures.
 */
export async function revalidateRosterById(rosterId, actorUser) {
  const roster = await Roster.findById(rosterId);
  if (!roster) throw new ApiError(404, 'Roster not found');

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

  const preservedMetaBySig = new Map();
  for (const ec of existingConflicts) {
    if (
      ec.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN ||
      ec.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.ACKNOWLEDGED
    ) {
      preservedMetaBySig.set(conflictSignature(ec), {
        resolutionStatus: ec.resolutionStatus,
        resolvedBy: ec.resolvedBy,
        resolvedAt: ec.resolvedAt,
        resolutionNote: ec.resolutionNote,
      });
    }
  }

  const plainEntries = roster.entries.map((e) =>
    typeof e.toObject === 'function' ? e.toObject() : e
  );

  const { conflicts: detected, summary } = detectRosterConflicts({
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

  const mergedConflicts = detected.map((c) => {
    const sig = conflictSignature(c);
    const preserved = preservedMetaBySig.get(sig);
    return {
      ...c,
      rosterId: roster._id,
      ...(preserved ? preserved : {}),
    };
  });

  await Conflict.deleteMany({ rosterId: roster._id });
  const savedConflicts =
    mergedConflicts.length > 0
      ? await Conflict.insertMany(mergedConflicts)
      : [];

  const openUnresolvedCount = mergedConflicts.filter(
    (c) =>
      c.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.OPEN ||
      c.resolutionStatus === CONFLICT_RESOLUTION_STATUSES.ACKNOWLEDGED
  ).length;

  roster.summary = {
    ...summary,
    openConflictsCount: openUnresolvedCount,
  };
  await roster.save();

  await RosterAuditLog.create({
    rosterId: roster._id,
    action: AUDIT_ACTIONS.REVALIDATED,
    performedBy: actorUser._id,
    newState: {
      openConflictsCount: openUnresolvedCount,
      coveragePercentage: summary.coveragePercentage,
    },
    reason: 'Manual/targeted roster validation run.',
  });

  const blockingCount = savedConflicts.filter(isMandatoryBlockingConflict).length;

  return {
    rosterId: roster._id,
    status: roster.status,
    summary: roster.summary,
    conflictsCount: savedConflicts.length,
    blockingConflictsCount: blockingCount,
    isPublishable: blockingCount === 0,
  };
}

export async function publishRosterById(rosterId, actorUser) {
  const validation = await revalidateRosterById(rosterId, actorUser);

  if (!validation.isPublishable) {
    throw new ApiError(
      409,
      `Cannot publish roster: ${validation.blockingConflictsCount} unresolved mandatory conflict(s) remain. Resolve or record an authorized override first.`,
      { blockingConflictsCount: validation.blockingConflictsCount }
    );
  }

  const roster = await Roster.findByIdAndUpdate(
    rosterId,
    {
      status: ROSTER_STATUSES.PUBLISHED,
      publishedAt: new Date(),
      publishedBy: actorUser._id,
    },
    { new: true }
  ).lean();

  await RosterAuditLog.create({
    rosterId: roster._id,
    action: AUDIT_ACTIONS.PUBLISHED,
    performedBy: actorUser._id,
    newState: {
      status: ROSTER_STATUSES.PUBLISHED,
      publishedAt: roster.publishedAt,
      coveragePercentage: roster.summary?.coveragePercentage,
    },
    reason: 'Roster passed publish validation gate and was published.',
  });

  return roster;
}

export async function unpublishRosterById(rosterId, actorUser) {
  const roster = await Roster.findById(rosterId);
  if (!roster) throw new ApiError(404, 'Roster not found');

  if (roster.status !== ROSTER_STATUSES.PUBLISHED) {
    throw new ApiError(400, 'Roster is not currently published');
  }

  roster.status = ROSTER_STATUSES.DRAFT;
  await roster.save();

  await RosterAuditLog.create({
    rosterId: roster._id,
    action: AUDIT_ACTIONS.MANUAL_EDIT,
    performedBy: actorUser._id,
    previousState: { status: ROSTER_STATUSES.PUBLISHED },
    newState: { status: ROSTER_STATUSES.DRAFT },
    reason: 'Published roster unlocked back to DRAFT by Admin.',
  });

  return roster;
}
