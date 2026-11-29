import { Conflict, Employee, Roster } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ROLES } from '../utils/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateMonthlyRoster } from '../services/roster/rosterGenerator.js';
import {
  publishRosterById,
  revalidateRosterById,
  unpublishRosterById,
} from '../services/conflictService.js';
import { editRosterEntry } from '../services/roster/rosterEditService.js';
import {
  applyTargetedRevalidation,
  getRevalidationPlan,
  getRosterAuditLogs,
} from '../services/roster/changeManagementService.js';

export const generate = asyncHandler(async (req, res) => {
  const result = await generateMonthlyRoster({
    ...req.body,
    generatedBy: req.user._id,
  });

  res.status(201).json({
    success: true,
    message: `Monthly roster generated (${result.summary.coveragePercentage}% coverage, ${result.conflictsCount} conflict(s) detected)`,
    data: {
      rosterId: result.roster._id,
      month: result.roster.month,
      year: result.roster.year,
      status: result.roster.status,
      summary: result.summary,
      conflictsCount: result.conflictsCount,
    },
  });
});

export const list = asyncHandler(async (req, res) => {
  const { month, year, brandId, processId, podId, employeeId } = req.query;

  if (month && year) {
    const roster = await Roster.findOne({ month, year })
      .populate('entries.employeeId', 'fullName employeeCode podId defaultWeeklyOffs')
      .populate('entries.brandId', 'brandName brandCode')
      .populate('entries.processId', 'processName processCode')
      .populate('generatedBy', 'name email')
      .lean();

    if (!roster) {
      return res.status(200).json({
        success: true,
        data: { roster: null, conflicts: [] },
      });
    }

    let scopedPodEmployeeIds = null;
    if (req.user.role === ROLES.POD_LEAD && req.user.employeeId?.podId) {
      const podEmps = await Employee.find({ podId: req.user.employeeId.podId })
        .select('_id')
        .lean();
      scopedPodEmployeeIds = new Set(podEmps.map((e) => String(e._id)));
    } else if (podId) {
      const podEmps = await Employee.find({ podId }).select('_id').lean();
      scopedPodEmployeeIds = new Set(podEmps.map((e) => String(e._id)));
    }

    const filteredEntries = roster.entries.filter((entry) => {
      const eId = String(entry.employeeId?._id || entry.employeeId);
      if (req.user.role === ROLES.EMPLOYEE) {
        if (eId !== String(req.user.employeeId?._id)) return false;
      }
      if (scopedPodEmployeeIds && !scopedPodEmployeeIds.has(eId)) return false;
      if (employeeId && eId !== String(employeeId)) return false;
      if (brandId && String(entry.brandId?._id || entry.brandId) !== String(brandId)) {
        return false;
      }
      if (processId && String(entry.processId?._id || entry.processId) !== String(processId)) {
        return false;
      }
      return true;
    });

    const conflicts = await Conflict.find({ rosterId: roster._id })
      .populate('brandId', 'brandName brandCode')
      .populate('processId', 'processName processCode')
      .populate('employeeId', 'fullName employeeCode')
      .populate('suggestedReplacementIds', 'fullName employeeCode')
      .sort({ date: 1, severity: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        roster: { ...roster, entries: filteredEntries },
        conflicts,
      },
    });
  }

  const rosters = await Roster.find({})
    .select('month year status summary generatedAt publishedAt')
    .sort({ year: -1, month: -1 })
    .lean();

  return res.status(200).json({
    success: true,
    data: { rosters },
  });
});

export const getById = asyncHandler(async (req, res) => {
  const roster = await Roster.findById(req.params.id)
    .populate('entries.employeeId', 'fullName employeeCode podId')
    .populate('entries.brandId', 'brandName brandCode')
    .populate('entries.processId', 'processName processCode')
    .lean();

  if (!roster) throw new ApiError(404, 'Roster not found');

  const conflicts = await Conflict.find({ rosterId: roster._id })
    .populate('brandId', 'brandName brandCode')
    .populate('processId', 'processName processCode')
    .populate('employeeId', 'fullName employeeCode')
    .populate('suggestedReplacementIds', 'fullName employeeCode')
    .sort({ date: 1 })
    .lean();

  res.status(200).json({
    success: true,
    data: { roster, conflicts },
  });
});

export const validateRoster = asyncHandler(async (req, res) => {
  const result = await revalidateRosterById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: result.isPublishable
      ? 'Validation passed: roster is ready to publish'
      : `Validation completed: ${result.blockingConflictsCount} blocking conflict(s) found`,
    data: result,
  });
});

export const publish = asyncHandler(async (req, res) => {
  const roster = await publishRosterById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Roster published successfully',
    data: { roster },
  });
});

export const unpublish = asyncHandler(async (req, res) => {
  const roster = await unpublishRosterById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Roster unlocked back to DRAFT',
    data: { roster },
  });
});

export const previewEntryEdit = asyncHandler(async (req, res) => {
  const result = await editRosterEntry({
    rosterId: req.params.id,
    ...req.body,
    commit: false,
    actorUser: req.user,
  });
  res.status(200).json({
    success: true,
    data: result,
  });
});

export const applyEntryEdit = asyncHandler(async (req, res) => {
  const result = await editRosterEntry({
    rosterId: req.params.id,
    ...req.body,
    commit: true,
    actorUser: req.user,
  });
  res.status(200).json({
    success: true,
    message: 'Roster entry updated and validated',
    data: result,
  });
});

export const getAuditLogs = asyncHandler(async (req, res) => {
  const data = await getRosterAuditLogs(req.params.id);
  res.status(200).json({ success: true, data });
});

export const getRevalidationSuggestions = asyncHandler(async (req, res) => {
  const data = await getRevalidationPlan(req.params.id);
  res.status(200).json({ success: true, data });
});

export const revalidateAffected = asyncHandler(async (req, res) => {
  const data = await applyTargetedRevalidation({
    rosterId: req.params.id,
    ...req.body,
    actorUser: req.user,
  });
  res.status(200).json({
    success: true,
    message: data.replacementAssigned
      ? 'Impacted entry revalidated and backup replacement assigned'
      : 'Impacted entry converted to leave and coverage revalidated',
    data,
  });
});
