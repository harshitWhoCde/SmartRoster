import {
  Brand,
  Conflict,
  Employee,
  Holiday,
  Pod,
  Process,
  Roster,
  WorkingRule,
} from '../models/index.js';
import {
  CONFLICT_RESOLUTION_STATUSES,
  ROLES,
  ROSTER_ENTRY_STATUSES,
} from '../utils/constants.js';
import { formatDateKey, getDaysInMonth } from '../utils/dateUtils.js';
import { evaluateWorkingRuleForDate } from './roster/coverageChecker.js';

/**
 * Generates comprehensive monthly workforce analytics strictly from persisted
 * Roster, Conflict, WorkingRule, Pod, Brand, and Process records.
 */
export async function getMonthlyReport({ month, year }, user) {
  const roster = await Roster.findOne({ month, year })
    .populate('entries.employeeId', 'fullName employeeCode podId')
    .populate('entries.brandId', 'brandName brandCode')
    .populate('entries.processId', 'processName processCode')
    .lean();

  if (!roster) {
    return {
      hasRoster: false,
      month,
      year,
      rosterMeta: null,
      employeeMetrics: [],
      brandStaffing: [],
      processCoverage: [],
      podWorkload: [],
      leaveAndOffDistribution: [],
      unresolvedConflicts: { bySeverity: {}, items: [] },
    };
  }

  const monthStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(year, month, 0, 0, 0, 0, 0));

  const [pods, brands, processes, workingRules, holidays, conflicts] =
    await Promise.all([
      Pod.find({ isActive: true }).lean(),
      Brand.find({}).lean(),
      Process.find({}).lean(),
      WorkingRule.find({ isActive: true }).lean(),
      Holiday.find({
        isActive: true,
        date: { $gte: monthStart, $lte: monthEnd },
      }).lean(),
      Conflict.find({
        rosterId: roster._id,
        resolutionStatus: {
          $in: [
            CONFLICT_RESOLUTION_STATUSES.OPEN,
            CONFLICT_RESOLUTION_STATUSES.ACKNOWLEDGED,
          ],
        },
      })
        .populate('brandId', 'brandName')
        .populate('processId', 'processName')
        .populate('employeeId', 'fullName')
        .sort({ date: 1 })
        .lean(),
    ]);

  let scopedEmpIdSet = null;
  if (user.role === ROLES.POD_LEAD && user.employeeId?.podId) {
    const podEmps = await Employee.find({ podId: user.employeeId.podId })
      .select('_id')
      .lean();
    scopedEmpIdSet = new Set(podEmps.map((e) => String(e._id)));
  }

  const podMap = new Map(pods.map((p) => [String(p._id), p]));
  const brandMap = new Map(brands.map((b) => [String(b._id), b]));
  const processMap = new Map(processes.map((p) => [String(p._id), p]));

  const empStats = new Map();
  const podStats = new Map();
  const brandShiftStats = new Map(); // brandId -> { shifts, empSet }
  const processShiftStats = new Map(); // processId -> { shifts }

  for (const pod of pods) {
    podStats.set(String(pod._id), {
      podId: pod._id,
      podName: pod.podName,
      podCode: pod.podCode,
      employees: new Set(),
      workingShifts: 0,
      weeklyOffDays: 0,
      leaveDays: 0,
    });
  }

  const distCounts = {
    WORKING: 0,
    WEEKLY_OFF: 0,
    LEAVE: 0,
    COMP_OFF: 0,
    PUBLIC_HOLIDAY: 0,
    NOT_REQUIRED: 0,
  };

  // Track filled slots per (dateKey|brandId|processId) across full company roster
  const filledSliceMap = new Map();

  for (const entry of roster.entries) {
    const empObj = entry.employeeId;
    const empId = String(empObj?._id || empObj);
    const dateKey = formatDateKey(entry.date);

    if (entry.status === ROSTER_ENTRY_STATUSES.WORKING && entry.brandId && entry.processId) {
      const bId = String(entry.brandId?._id || entry.brandId);
      const pId = String(entry.processId?._id || entry.processId);
      const sliceKey = `${dateKey}|${bId}|${pId}`;
      filledSliceMap.set(sliceKey, (filledSliceMap.get(sliceKey) || 0) + 1);

      if (!brandShiftStats.has(bId)) {
        brandShiftStats.set(bId, { shifts: 0, employees: new Set() });
      }
      brandShiftStats.get(bId).shifts += 1;
      brandShiftStats.get(bId).employees.add(empId);

      processShiftStats.set(pId, (processShiftStats.get(pId) || 0) + 1);
    }

    if (scopedEmpIdSet && !scopedEmpIdSet.has(empId)) continue;

    distCounts[entry.status] = (distCounts[entry.status] || 0) + 1;

    if (!empStats.has(empId)) {
      const podId = empObj?.podId ? String(empObj.podId) : null;
      empStats.set(empId, {
        employeeId: empId,
        employeeCode: empObj?.employeeCode || '',
        fullName: empObj?.fullName || 'Unknown',
        podName: podId && podMap.get(podId) ? podMap.get(podId).podName : 'Unassigned',
        workingDateSet: new Set(),
        totalShifts: 0,
        weeklyOffDays: 0,
        leaveDays: 0,
        compOffDays: 0,
        holidayDays: 0,
        brandsSet: new Set(),
      });
    }

    const es = empStats.get(empId);
    const podId = empObj?.podId ? String(empObj.podId) : null;
    const ps = podId ? podStats.get(podId) : null;
    if (ps) ps.employees.add(empId);

    if (entry.status === ROSTER_ENTRY_STATUSES.WORKING) {
      es.workingDateSet.add(dateKey);
      es.totalShifts += 1;
      if (entry.brandId?.brandName) es.brandsSet.add(entry.brandId.brandName);
      if (ps) ps.workingShifts += 1;
    } else if (entry.status === ROSTER_ENTRY_STATUSES.WEEKLY_OFF) {
      es.weeklyOffDays += 1;
      if (ps) ps.weeklyOffDays += 1;
    } else if (entry.status === ROSTER_ENTRY_STATUSES.LEAVE) {
      es.leaveDays += 1;
      if (ps) ps.leaveDays += 1;
    } else if (entry.status === ROSTER_ENTRY_STATUSES.COMP_OFF) {
      es.compOffDays += 1;
      if (ps) ps.leaveDays += 1;
    } else if (entry.status === ROSTER_ENTRY_STATUSES.PUBLIC_HOLIDAY) {
      es.holidayDays += 1;
    }
  }

  // Brand-wise & Process-wise coverage against WorkingRules
  const days = getDaysInMonth(year, month);
  const brandCoverageAcc = new Map();
  const processCoverageAcc = new Map();

  for (const date of days) {
    const dk = formatDateKey(date);
    for (const rule of workingRules) {
      const bId = String(rule.brandId);
      const pId = String(rule.processId);
      const evalRule = evaluateWorkingRuleForDate(rule, date, holidays);
      if (!evalRule.isOperational) continue;

      const required = evalRule.requiredStaff;
      const filled = filledSliceMap.get(`${dk}|${bId}|${pId}`) || 0;
      const cappedFilled = Math.min(filled, required);

      if (!brandCoverageAcc.has(bId)) {
        brandCoverageAcc.set(bId, { required: 0, filled: 0 });
      }
      brandCoverageAcc.get(bId).required += required;
      brandCoverageAcc.get(bId).filled += cappedFilled;

      if (!processCoverageAcc.has(pId)) {
        processCoverageAcc.set(pId, { required: 0, filled: 0 });
      }
      processCoverageAcc.get(pId).required += required;
      processCoverageAcc.get(pId).filled += cappedFilled;
    }
  }

  const employeeMetrics = Array.from(empStats.values())
    .map((e) => ({
      employeeId: e.employeeId,
      employeeCode: e.employeeCode,
      fullName: e.fullName,
      podName: e.podName,
      workingDays: e.workingDateSet.size,
      totalShifts: e.totalShifts,
      weeklyOffDays: e.weeklyOffDays,
      leaveDays: e.leaveDays,
      compOffDays: e.compOffDays,
      holidayDays: e.holidayDays,
      brandsCovered: Array.from(e.brandsSet),
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  const brandStaffing = brands
    .filter((b) => b.isActive || brandShiftStats.has(String(b._id)))
    .map((b) => {
      const bId = String(b._id);
      const stats = brandShiftStats.get(bId) || { shifts: 0, employees: new Set() };
      const cov = brandCoverageAcc.get(bId) || { required: 0, filled: 0 };
      const openConflicts = conflicts.filter(
        (c) => String(c.brandId?._id || c.brandId) === bId
      ).length;
      return {
        brandId: bId,
        brandName: b.brandName,
        brandCode: b.brandCode,
        uniqueEmployeesCount: stats.employees.size,
        totalAssignedShifts: stats.shifts,
        requiredSlots: cov.required,
        filledSlots: cov.filled,
        coveragePercentage:
          cov.required === 0 ? 100 : Number(((cov.filled / cov.required) * 100).toFixed(1)),
        openConflictsCount: openConflicts,
      };
    });

  const processCoverage = processes
    .filter((p) => p.isActive || processShiftStats.has(String(p._id)))
    .map((p) => {
      const pId = String(p._id);
      const cov = processCoverageAcc.get(pId) || { required: 0, filled: 0 };
      return {
        processId: pId,
        processName: p.processName,
        processCode: p.processCode,
        totalAssignedShifts: processShiftStats.get(pId) || 0,
        requiredSlots: cov.required,
        filledSlots: cov.filled,
        coveragePercentage:
          cov.required === 0 ? 100 : Number(((cov.filled / cov.required) * 100).toFixed(1)),
      };
    });

  const podWorkload = Array.from(podStats.values())
    .filter((p) => !scopedEmpIdSet || p.employees.size > 0)
    .map((p) => ({
      podId: p.podId,
      podName: p.podName,
      podCode: p.podCode,
      employeeCount: p.employees.size,
      workingShifts: p.workingShifts,
      weeklyOffDays: p.weeklyOffDays,
      leaveDays: p.leaveDays,
      avgShiftsPerEmployee:
        p.employees.size === 0
          ? 0
          : Number((p.workingShifts / p.employees.size).toFixed(1)),
    }));

  const bySeverity = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
  for (const c of conflicts) {
    bySeverity[c.severity] = (bySeverity[c.severity] || 0) + 1;
  }

  return {
    hasRoster: true,
    month,
    year,
    rosterMeta: {
      rosterId: roster._id,
      status: roster.status,
      coveragePercentage: roster.summary?.coveragePercentage ?? 0,
      totalEntries: roster.entries.length,
      unresolvedConflictsCount: conflicts.length,
      publishedAt: roster.publishedAt,
    },
    employeeMetrics,
    brandStaffing,
    processCoverage,
    podWorkload,
    leaveAndOffDistribution: [
      { name: 'Working', count: distCounts.WORKING },
      { name: 'Weekly Off', count: distCounts.WEEKLY_OFF },
      { name: 'Leave', count: distCounts.LEAVE },
      { name: 'Comp-Off', count: distCounts.COMP_OFF },
      { name: 'Public Holiday', count: distCounts.PUBLIC_HOLIDAY },
    ],
    unresolvedConflicts: {
      bySeverity,
      items: conflicts.slice(0, 25),
    },
  };
}

function escapeCsv(val) {
  const str = String(val ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvFromReport(report, type = 'employees') {
  if (!report.hasRoster) {
    return 'Message\nNo roster data found for selected month and year\n';
  }

  if (type === 'brands') {
    const header = [
      'Brand Code',
      'Brand Name',
      'Unique Employees',
      'Total Shifts',
      'Required Slots',
      'Filled Slots',
      'Coverage %',
      'Open Conflicts',
    ];
    const rows = report.brandStaffing.map((b) =>
      [
        b.brandCode,
        b.brandName,
        b.uniqueEmployeesCount,
        b.totalAssignedShifts,
        b.requiredSlots,
        b.filledSlots,
        b.coveragePercentage,
        b.openConflictsCount,
      ]
        .map(escapeCsv)
        .join(',')
    );
    return [header.join(','), ...rows].join('\n');
  }

  const header = [
    'Employee Code',
    'Full Name',
    'Pod',
    'Working Days',
    'Total Shifts',
    'Weekly Off Days',
    'Leave Days',
    'Comp-Off Days',
    'Public Holidays',
    'Brands Covered',
  ];
  const rows = report.employeeMetrics.map((e) =>
    [
      e.employeeCode,
      e.fullName,
      e.podName,
      e.workingDays,
      e.totalShifts,
      e.weeklyOffDays,
      e.leaveDays,
      e.compOffDays,
      e.holidayDays,
      e.brandsCovered.join('; '),
    ]
      .map(escapeCsv)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}
