import {
  Brand,
  Conflict,
  Employee,
  Leave,
  Pod,
  Process,
  Roster,
  RosterAuditLog,
  Assignment,
} from '../models/index.js';
import {
  CONFLICT_RESOLUTION_STATUSES,
  CONFLICT_SEVERITIES,
  LEAVE_STATUSES,
  ROLES,
  ROSTER_ENTRY_STATUSES,
} from '../utils/constants.js';
import { formatDateKey, toUtcMidnight } from '../utils/dateUtils.js';

/**
 * Computes real-time operational dashboard KPIs, chart datasets, and action lists
 * directly from MongoDB collections (no hardcoded mock numbers).
 */
export async function getDashboardOverview(user) {
  const today = toUtcMidnight(new Date());
  const todayKey = formatDateKey(today);
  const currentMonth = today.getUTCMonth() + 1;
  const currentYear = today.getUTCFullYear();

  const employeeFilter = { isActive: true };
  if (user.role === ROLES.POD_LEAD && user.employeeId?.podId) {
    employeeFilter.podId = user.employeeId.podId;
  } else if (user.role === ROLES.EMPLOYEE && user.employeeId?._id) {
    employeeFilter._id = user.employeeId._id;
  }

  const [
    totalEmployees,
    totalBrands,
    totalProcesses,
    totalPods,
    pendingLeavesCount,
    pendingLeaves,
    currentRoster,
    podsList,
    brandsList,
    scopedEmployees,
  ] = await Promise.all([
    Employee.countDocuments(employeeFilter),
    Brand.countDocuments({ isActive: true }),
    Process.countDocuments({ isActive: true }),
    Pod.countDocuments({ isActive: true }),
    Leave.countDocuments({
      status: LEAVE_STATUSES.PENDING,
      ...(user.role === ROLES.EMPLOYEE && user.employeeId?._id
        ? { employeeId: user.employeeId._id }
        : {}),
    }),
    Leave.find({
      status: LEAVE_STATUSES.PENDING,
      ...(user.role === ROLES.EMPLOYEE && user.employeeId?._id
        ? { employeeId: user.employeeId._id }
        : {}),
    })
      .populate('employeeId', 'fullName employeeCode podId')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Roster.findOne({ month: currentMonth, year: currentYear })
      .populate('entries.employeeId', 'fullName employeeCode podId')
      .populate('entries.brandId', 'brandName brandCode')
      .populate('entries.processId', 'processName processCode')
      .lean(),
    Pod.find({ isActive: true }).select('podName podCode').lean(),
    Brand.find({ isActive: true }).select('brandName brandCode').lean(),
    Employee.find(employeeFilter).select('_id fullName employeeCode podId').lean(),
  ]);

  const scopedEmployeeIds = new Set(scopedEmployees.map((e) => String(e._id)));

  // Today's breakdown from current month's roster
  let workingToday = 0;
  let onLeaveToday = 0;
  let onWeeklyOffToday = 0;
  const todayAvailability = [];

  if (currentRoster?.entries?.length) {
    const seenEmployeeToday = new Set();
    for (const entry of currentRoster.entries) {
      const empId = String(entry.employeeId?._id || entry.employeeId);
      if (!scopedEmployeeIds.has(empId)) continue;
      if (formatDateKey(entry.date) !== todayKey) continue;

      if (!seenEmployeeToday.has(empId)) {
        seenEmployeeToday.add(empId);
        if (entry.status === ROSTER_ENTRY_STATUSES.WORKING) workingToday += 1;
        else if (
          entry.status === ROSTER_ENTRY_STATUSES.LEAVE ||
          entry.status === ROSTER_ENTRY_STATUSES.COMP_OFF
        ) {
          onLeaveToday += 1;
        } else if (entry.status === ROSTER_ENTRY_STATUSES.WEEKLY_OFF) {
          onWeeklyOffToday += 1;
        }
      }

      todayAvailability.push({
        employeeId: empId,
        employeeName: entry.employeeId?.fullName || 'Unknown',
        employeeCode: entry.employeeId?.employeeCode || '',
        brandName: entry.brandId?.brandName || '-',
        processName: entry.processId?.processName || '-',
        status: entry.status,
        shift: entry.shift || { startTime: '', endTime: '' },
      });
    }
  }

  // Open conflicts & critical conflicts
  let openConflictsCount = 0;
  let criticalConflicts = [];
  let recentChanges = [];

  if (currentRoster?._id) {
    const [openCount, criticalList, auditList] = await Promise.all([
      Conflict.countDocuments({
        rosterId: currentRoster._id,
        resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
      }),
      Conflict.find({
        rosterId: currentRoster._id,
        resolutionStatus: CONFLICT_RESOLUTION_STATUSES.OPEN,
        severity: { $in: [CONFLICT_SEVERITIES.CRITICAL, CONFLICT_SEVERITIES.HIGH] },
      })
        .populate('brandId', 'brandName')
        .populate('processId', 'processName')
        .populate('employeeId', 'fullName')
        .sort({ date: 1 })
        .limit(5)
        .lean(),
      RosterAuditLog.find({ rosterId: currentRoster._id })
        .populate('performedBy', 'name role')
        .populate('affectedEmployeeId', 'fullName')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    openConflictsCount = openCount;
    criticalConflicts = criticalList;
    recentChanges = auditList;
  }

  // Chart 1: Employee distribution across Pods
  const podCountMap = new Map();
  for (const pod of podsList) {
    podCountMap.set(String(pod._id), { name: pod.podName, count: 0 });
  }
  for (const emp of scopedEmployees) {
    if (emp.podId && podCountMap.has(String(emp.podId))) {
      podCountMap.get(String(emp.podId)).count += 1;
    }
  }
  const podDistribution = Array.from(podCountMap.values());

  // Chart 2: Employee distribution across Brands (from active assignments)
  const activeAssignments = await Assignment.find({ isActive: true })
    .select('employeeId brandId')
    .lean();
  const brandEmployeeSets = new Map();
  for (const brand of brandsList) {
    brandEmployeeSets.set(String(brand._id), { name: brand.brandName, employees: new Set() });
  }
  for (const assignment of activeAssignments) {
    const bId = String(assignment.brandId);
    const eId = String(assignment.employeeId);
    if (brandEmployeeSets.has(bId) && scopedEmployeeIds.has(eId)) {
      brandEmployeeSets.get(bId).employees.add(eId);
    }
  }
  const brandDistribution = Array.from(brandEmployeeSets.values()).map((b) => ({
    name: b.name,
    count: b.employees.size,
  }));

  // Chart 3: Working vs Off distribution for current month roster
  const rosterSummary = currentRoster?.summary || {};
  const workingVsOff = [
    { name: 'Working', value: rosterSummary.workingCount || 0 },
    { name: 'Weekly Off', value: rosterSummary.weeklyOffCount || 0 },
    { name: 'Leave', value: rosterSummary.leaveCount || 0 },
    { name: 'Public Holiday', value: rosterSummary.holidayCount || 0 },
    { name: 'Comp-Off', value: rosterSummary.compOffCount || 0 },
  ];

  const completionPercentage = currentRoster?.summary?.coveragePercentage || 0;

  return {
    currentDate: todayKey,
    period: { month: currentMonth, year: currentYear },
    kpis: {
      totalEmployees,
      totalBrands,
      totalProcesses,
      totalPods,
      workingToday,
      onLeaveToday,
      onWeeklyOffToday,
      activeBrands: totalBrands,
      rosterCompletionPercentage: completionPercentage,
      rosterStatus: currentRoster?.status || 'NOT_GENERATED',
      pendingLeaveRequests: pendingLeavesCount,
      schedulingConflicts: openConflictsCount,
      coverageGaps: currentRoster?.summary?.openConflictsCount || openConflictsCount,
    },
    charts: {
      podDistribution,
      brandDistribution,
      workingVsOff,
    },
    lists: {
      todayAvailability: todayAvailability.slice(0, 8),
      pendingLeaves,
      recentChanges,
      criticalConflicts,
    },
  };
}
