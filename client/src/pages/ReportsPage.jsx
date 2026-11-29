import { useEffect, useState } from 'react';
import {
  Download,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  Users,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { reportService } from '../services/reportService';
import { useToast } from '../context/ToastContext';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/StatusBadge';
import { DataTable } from '../components/common/DataTable';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function ReportsPage() {
  const toast = useToast();
  const now = new Date();
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [year, setYear] = useState(now.getUTCFullYear());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = async () => {
    setLoading(true);
    try {
      const data = await reportService.getMonthly(month, year);
      setReport(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [month, year]);

  const handleExport = async (type) => {
    try {
      await reportService.downloadCsv(month, year, type);
      toast.success(`Exported ${type} CSV report`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const employeeColumns = [
    { key: 'employeeCode', header: 'Code' },
    { key: 'fullName', header: 'Employee' },
    { key: 'podName', header: 'Pod' },
    { key: 'workingDays', header: 'Working Days' },
    { key: 'totalShifts', header: 'Total Shifts' },
    { key: 'weeklyOffDays', header: 'Weekly Offs' },
    { key: 'leaveDays', header: 'Leaves' },
    { key: 'compOffDays', header: 'Comp-Offs' },
    { key: 'holidayDays', header: 'Holidays' },
    {
      key: 'brandsCovered',
      header: 'Brands Covered',
      render: (row) => row.brandsCovered?.join(', ') || '-',
    },
  ];

  const brandColumns = [
    { key: 'brandCode', header: 'Code' },
    { key: 'brandName', header: 'Brand' },
    { key: 'uniqueEmployeesCount', header: 'Staff Count' },
    { key: 'totalAssignedShifts', header: 'Assigned Shifts' },
    {
      key: 'slots',
      header: 'Required / Filled',
      render: (row) => `${row.filledSlots} / ${row.requiredSlots}`,
    },
    {
      key: 'coveragePercentage',
      header: 'Coverage',
      render: (row) => `${row.coveragePercentage}%`,
    },
    {
      key: 'openConflictsCount',
      header: 'Open Conflicts',
      render: (row) => (
        <span
          className={
            row.openConflictsCount > 0 ? 'font-semibold text-rose-600' : 'text-emerald-700'
          }
        >
          {row.openConflictsCount}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="2020"
            max="2100"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24 px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          {report?.rosterMeta && <StatusBadge status={report.rosterMeta.status} />}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!report?.hasRoster}
            onClick={() => handleExport('employees')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg disabled:opacity-40"
          >
            <Download className="h-4 w-4" /> Export Employee CSV
          </button>
          <button
            type="button"
            disabled={!report?.hasRoster}
            onClick={() => handleExport('brands')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg disabled:opacity-40"
          >
            <Download className="h-4 w-4" /> Export Brand Coverage CSV
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Computing monthly roster analytics..." />
      ) : !report?.hasRoster ? (
        <EmptyState
          title={`No roster available for ${MONTHS[month - 1]} ${year}`}
          description="Generate a roster for this month first to calculate staffing, leave, and coverage reports."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Roster Coverage"
              value={`${report.rosterMeta.coveragePercentage}%`}
              subtitle={`Status: ${report.rosterMeta.status}`}
              icon={CheckCircle2}
              tone={report.rosterMeta.coveragePercentage === 100 ? 'emerald' : 'amber'}
            />
            <StatCard
              title="Employees Scheduled"
              value={report.employeeMetrics.length}
              subtitle={`${report.rosterMeta.totalEntries} total roster entries`}
              icon={Users}
              tone="sky"
            />
            <StatCard
              title="Unresolved Conflicts"
              value={report.rosterMeta.unresolvedConflictsCount}
              subtitle={`Critical: ${report.unresolvedConflicts.bySeverity.CRITICAL || 0} • High: ${report.unresolvedConflicts.bySeverity.HIGH || 0}`}
              icon={AlertTriangle}
              tone={report.rosterMeta.unresolvedConflictsCount > 0 ? 'rose' : 'emerald'}
            />
            <StatCard
              title="Processes Tracked"
              value={report.processCoverage.length}
              subtitle={`${report.brandStaffing.length} brands analyzed`}
              icon={BarChart3}
              tone="slate"
            />
          </div>

          {/* Analytics Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Brand-Wise Coverage (%)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.brandStaffing}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="brandCode" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="coveragePercentage" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Pod-Wise Workload (Total Working Shifts)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.podWorkload}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="podName" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="workingShifts" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Process-Wise Coverage Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {report.processCoverage.map((proc) => (
              <div
                key={proc.processId}
                className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm"
              >
                <p className="text-xs font-semibold text-slate-500">
                  {proc.processCode}
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-0.5">
                  {proc.processName}
                </p>
                <p className="text-xl font-bold text-slate-900 mt-2">
                  {proc.coveragePercentage}%
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {proc.filledSlots} / {proc.requiredSlots} required slots
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Brand-Wise Staffing & Coverage Breakdown
            </h3>
            <DataTable
              columns={brandColumns}
              data={report.brandStaffing}
              keyField="brandId"
            />
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Monthly Employee Working Days, Offs & Leaves
            </h3>
            <DataTable
              columns={employeeColumns}
              data={report.employeeMetrics}
              keyField="employeeId"
            />
          </div>
        </>
      )}
    </div>
  );
}
