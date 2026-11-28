import {
  Assignment,
  Conflict,
  Employee,
  Leave,
  Roster,
  RosterAuditLog,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import {
  AUDIT_ACTIONS,
  CONFLICT_RESOLUTION_STATUSES,
  CONFLICT_SEVERITIES,
  CONFLICT_TYPES,
  LEAVE_STATUSES,
  ROLES,
  ROSTER_ENTRY_STATUSES,
  ROSTER_STATUSES,
} from '../utils/constants.js';
import {
  doDateRangesOverlap,
  formatDateKey,
  isDateInRange,
  toUtcMidnight,
} from '../utils/dateUtils.js';

export async function listLeaves(query, user) {
  const { page = 1, limit = 20, employeeId, status, leaveType, month, year } = query;
  const filter = {};

  if (user.role === ROLES.EMPLOYEE) {
    if (!user.employeeId?._id) {
      return { items: [], pagination: { page, limit, total: 0, totalPages: 1 } };
    }
    filter.employeeId = user.employeeId._id;
  } else if (user.role === ROLES.POD_LEAD) {
    if (!user.employeeId?.podId) {
      return { items: [], pagination: { page, limit, total: 0, totalPages: 1 } };
    }
    const podEmps = await Employee.find({ podId: user.employeeId.podId })
      .select('_id')
      .lean();
    const podEmpIds = podEmps.map((e) => e._id);
    if (employeeId) {
      if (!podEmpIds.some((id) => String(id) === String(employeeId))) {
        return { items: [], pagination: { page, limit, total: 0, totalPages: 1 } };
      }
      filter.employeeId = employeeId;
    } else {
      filter.employeeId = { $in: podEmpIds };
    }
  } else if (employeeId) {
    filter.employeeId = employeeId;
  }

  if (status) filter.status = status;
  if (leaveType) filter.leaveType = leaveType;

  if (month && year) {
    const monthStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(year, month, 0, 0, 0, 0, 0));
    filter.startDate = { $lte: monthEnd };
    filter.endDate = { $gte: monthStart };
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Leave.find(filter)
      .populate('employeeId', 'fullName employeeCode podId')
      .populate('approvedBy', 'name role')
      .sort({ status: 1, startDate: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Leave.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function submitLeaveRequest(payload, user) {
  let targetEmployeeId = payload.employeeId;

  if (user.role === ROLES.EMPLOYEE) {
    if (!user.employeeId?._id) {
      throw new ApiError(400, 'Your user account is not linked to an employee profile');
    }
    targetEmployeeId = user.employeeId._id;
  } else if (!targetEmployeeId) {
    if (user.employeeId?._id) {
      targetEmployeeId = user.employeeId._id;
    } else {
      throw new ApiError(400, 'employeeId is required when submitting for an employee');
    }
  }

  const employee = await Employee.findById(targetEmployeeId).lean();
  if (!employee) throw new ApiError(404, 'Employee not found');
  if (!employee.isActive) {
    throw new ApiError(400, 'Cannot submit leave for an inactive employee');
  }

  if (
    user.role === ROLES.POD_LEAD &&
    String(employee.podId) !== String(user.employeeId?.podId)
  ) {
    throw new ApiError(403, 'Pod Leads can only submit leaves for their own pod');
  }

  const startDate = toUtcMidnight(payload.startDate);
  const endDate = toUtcMidnight(payload.endDate);

  // Check overlapping pending/approved leaves
  const existingLeaves = await Leave.find({
    employeeId: targetEmployeeId,
    status: { $in: [LEAVE_STATUSES.PENDING, LEAVE_STATUSES.APPROVED] },
  }).lean();

  for (const existing of existingLeaves) {
    if (doDateRangesOverlap(startDate, endDate, existing.startDate, existing.endDate)) {
      throw new ApiError(
        409,
        'An active pending or approved leave request overlaps with these dates.'
      );
    }
  }

  // Always create as PENDING; never auto-approve
  const created = await Leave.create({
    employeeId: targetEmployeeId,
    leaveType: payload.leaveType,
    startDate,
    endDate,
    reason: payload.reason,
    status: LEAVE_STATUSES.PENDING,
  });

  return Leave.findById(created._id)
    .populate('employeeId', 'fullName employeeCode podId')
    .lean();
}

/**
 * Checks if an approved leave impacts any existing monthly rosters,
 * flags affected WORKING entries for revalidation, creates LEAVE_CONFLICT items
 * with eligible replacement suggestions, and logs audit history without
 * automatically overwriting unrelated entries or published rosters.
 */
export async function evaluateLeaveImpactOnRosters(leaveDoc, actorUser) {
  const start = toUtcMidnight(leaveDoc.startDate);
  const end = toUtcMidnight(leaveDoc.endDate);
  const leaveEmpId = String(leaveDoc.employeeId?._id || leaveDoc.employeeId);

  // Collect all (month, year) pairs spanned by [start, end]
  const monthYears = new Map();
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const endMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  while (cursor <= endMonth) {
    const m = cursor.getUTCMonth() + 1;
    const y = cursor.getUTCFullYear();
    monthYears.set(`${y}-${m}`, { month: m, year: y });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  const impactedDates = [];
  let conflictsCreated = 0;

  for (const { month, year } of monthYears.values()) {
    const roster = await Roster.findOne({ month, year });
    if (!roster) continue;

    let rosterModified = false;

    for (const entry of roster.entries) {
      if (
        String(entry.employeeId) === leaveEmpId &&
        entry.status === ROSTER_ENTRY_STATUSES.WORKING &&
        isDateInRange(entry.date, start, end)
      ) {
        entry.needsRevalidation = true;
        rosterModified = true;
        impactedDates.push(formatDateKey(entry.date));

        // Find potential backup candidates assigned to same brand+process
        let replacementIds = [];
        if (entry.brandId && entry.processId) {
          const candidateAssignments = await Assignment.find({
            brandId: entry.brandId,
            processId: entry.processId,
            isActive: true,
            employeeId: { $ne: leaveEmpId },
          })
            .select('employeeId')
            .lean();
          replacementIds = candidateAssignments.map((a) => a.employeeId);
        }

        await Conflict.create({
          rosterId: roster._id,
          month,
          year,
          conflictType: CONFLICT_TYPES.LEAVE_CONFLICT,
          severity: CONFLICT_SEVERITIES.CRITICAL,
          date: entry.date,
          brandId: entry.brandId || null,
          processId: entry.processId || null,
          employeeId: leaveEmpId,
          explanation: `Employee has an approved ${leaveDoc.leaveType.replace(/_/g, ' ')} on ${formatDateKey(entry.date)} while scheduled as WORKING.`,
          suggestedAction:
            replacementIds.length > 0
              ? 'Reassign shift to an available backup employee or convert entry to LEAVE and revalidate.'
              : 'No direct backup assigned on this Brand/Process; assign a qualified cross-brand backup.',
          suggestedReplacementIds: replacementIds,
          resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
        });
        conflictsCreated += 1;
      }
    }

    if (rosterModified) {
      roster.status = ROSTER_STATUSES.NEEDS_REVALIDATION;
      roster.summary.openConflictsCount =
        (roster.summary.openConflictsCount || 0) + conflictsCreated;
      await roster.save();

      await RosterAuditLog.create({
        rosterId: roster._id,
        action: AUDIT_ACTIONS.LEAVE_IMPACT,
        performedBy: actorUser._id,
        affectedEmployeeId: leaveEmpId,
        previousState: { leaveStatus: LEAVE_STATUSES.PENDING },
        newState: {
          leaveStatus: LEAVE_STATUSES.APPROVED,
          impactedDates,
          conflictsCreated,
        },
        reason: `Approved leave flagged ${impactedDates.length} scheduled working day(s) for revalidation.`,
      });
    }
  }

  return {
    hasImpact: impactedDates.length > 0,
    affectedDates: [...new Set(impactedDates)],
    affectedEntriesCount: impactedDates.length,
    conflictsCreated,
  };
}

export async function reviewLeaveRequest(id, { decision, reviewComments }, actorUser) {
  const leave = await Leave.findById(id).populate(
    'employeeId',
    'fullName employeeCode podId'
  );
  if (!leave) throw new ApiError(404, 'Leave request not found');

  if (leave.status !== LEAVE_STATUSES.PENDING) {
    throw new ApiError(400, `Leave request has already been ${leave.status.toLowerCase()}`);
  }

  if (actorUser.role === ROLES.POD_LEAD) {
    if (
      String(leave.employeeId?.podId) !== String(actorUser.employeeId?.podId)
    ) {
      throw new ApiError(403, 'Pod Leads can only review leaves within their pod');
    }
    if (
      actorUser.employeeId?._id &&
      String(leave.employeeId?._id) === String(actorUser.employeeId._id)
    ) {
      throw new ApiError(403, 'You cannot approve or reject your own leave request');
    }
  }

  leave.status = decision;
  leave.approvedBy = actorUser._id;
  leave.reviewedAt = new Date();
  leave.reviewComments = reviewComments || '';
  await leave.save();

  let rosterImpact = {
    hasImpact: false,
    affectedDates: [],
    affectedEntriesCount: 0,
    conflictsCreated: 0,
  };

  if (decision === LEAVE_STATUSES.APPROVED) {
    rosterImpact = await evaluateLeaveImpactOnRosters(leave, actorUser);
  }

  const updated = await Leave.findById(leave._id)
    .populate('employeeId', 'fullName employeeCode podId')
    .populate('approvedBy', 'name role')
    .lean();

  return {
    leave: updated,
    rosterImpact,
  };
}
