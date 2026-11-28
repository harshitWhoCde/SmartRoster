import { useEffect, useState } from 'react';
import {
  Users,
  Building2,
  Layers,
  Workflow,
  CalendarCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { dashboardService } from '../services/dashboardService';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';

const PIE_COLORS = ['#10b981', '#64748b', '#f43f5e', '#0ea5e9', '#a855f7'];

export function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const overview = await dashboardService.getOverview();
      setData(overview);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return <LoadingSpinner label="Loading live operations metrics..." />;
  }

  if (error) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-center space-y-3">
        <p className="text-sm font-medium text-rose-700">{error}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
        >
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};
  const lists = data?.lists || {};
  const hasWorkingVsOffData = (charts.workingVsOff || []).some((d) => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Total Employees"
          value={kpis.totalEmployees ?? 0}
          subtitle={`${kpis.workingToday ?? 0} working • ${kpis.onLeaveToday ?? 0} leave • ${kpis.onWeeklyOffToday ?? 0} off today`}
          icon={Users}
          tone="slate"
        />
        <StatCard
          title="Active Brands & Processes"
          value={`${kpis.totalBrands ?? 0} / ${kpis.totalProcesses ?? 0}`}
          subtitle={`${kpis.totalPods ?? 0} operational pods`}
          icon={Building2}
          tone="sky"
        />
        <StatCard
          title="Roster Coverage"
          value={`${kpis.rosterCompletionPercentage ?? 0}%`}
          subtitle={`Status: ${String(kpis.rosterStatus || 'NOT_GENERATED').replace(/_/g, ' ')}`}
          icon={CalendarCheck}
          tone="emerald"
        />
        <StatCard
          title="Conflicts & Pending Leaves"
          value={`${kpis.schedulingConflicts ?? 0} / ${kpis.pendingLeaveRequests ?? 0}`}
          subtitle="Open conflicts / pending approvals"
          icon={AlertTriangle}
          tone={kpis.schedulingConflicts > 0 ? 'rose' : 'amber'}
        />
      </div>

      {/* Middle Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Layers className="h-4 w-4 text-slate-500" />
              Employees Across Pods
            </h2>
          </div>
          {charts.podDistribution?.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.podDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0f172a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No pods configured"
              description="Pod distribution will render once pods and employees are added."
            />
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Workflow className="h-4 w-4 text-slate-500" />
              Employees Across Brands
            </h2>
          </div>
          {charts.brandDistribution?.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.brandDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0284c7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No brand allocations yet"
              description="Brand staffing distribution will appear after assignments are created."
            />
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-slate-500" />
              Working vs Off Distribution
            </h2>
          </div>
          {hasWorkingVsOffData ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.workingVsOff.filter((d) => d.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={75}
                    label
                  >
                    {charts.workingVsOff
                      .filter((d) => d.value > 0)
                      .map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No roster generated"
              description="Generate the monthly roster to inspect working vs off-day splits."
            />
          )}
        </div>
      </div>

      {/* Bottom Operational Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-500" />
            Today&apos;s Employee Availability
          </h2>
          {lists.todayAvailability?.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {lists.todayAvailability.map((item, idx) => (
                <div
                  key={`${item.employeeId}-${idx}`}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">
                      {item.employeeName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {item.brandName} • {item.processName}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No roster entries for today"
              description="Once a monthly roster is generated, today's staffing status will appear here."
            />
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-slate-500" />
            Critical Conflicts & Pending Leaves
          </h2>
          {lists.criticalConflicts?.length > 0 || lists.pendingLeaves?.length > 0 ? (
            <div className="space-y-3">
              {lists.criticalConflicts.map((c) => (
                <div
                  key={c._id}
                  className="p-3 rounded-lg border border-rose-200 bg-rose-50/50 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-rose-900">
                      {c.brandId?.brandName || 'Brand'} • {c.processId?.processName || 'Process'}
                    </p>
                    <p className="text-xs text-rose-700 mt-0.5">{c.explanation}</p>
                  </div>
                  <StatusBadge status={c.severity} />
                </div>
              ))}
              {lists.pendingLeaves.map((leave) => (
                <div
                  key={leave._id}
                  className="p-3 rounded-lg border border-amber-200 bg-amber-50/40 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {leave.employeeId?.fullName || 'Employee'} ({leave.leaveType.replace(/_/g, ' ')})
                    </p>
                    <p className="text-xs text-slate-600 truncate">{leave.reason}</p>
                  </div>
                  <StatusBadge status={leave.status} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No urgent alerts"
              description="Critical scheduling conflicts and pending leave approvals will show here."
            />
          )}
        </div>
      </div>
    </div>
  );
}
