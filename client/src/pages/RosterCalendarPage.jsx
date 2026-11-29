import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Plus } from 'lucide-react';
import { rosterService } from '../services/rosterService';
import {
  brandService,
  employeeService,
  podService,
  processService,
} from '../services/masterDataService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { EntryEditModal } from '../components/roster/EntryEditModal';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CELL_STYLES = {
  WORKING: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  WEEKLY_OFF: 'bg-slate-100 text-slate-600 border-slate-200',
  LEAVE: 'bg-rose-50 text-rose-800 border-rose-200',
  PUBLIC_HOLIDAY: 'bg-sky-50 text-sky-800 border-sky-200',
  COMP_OFF: 'bg-purple-50 text-purple-800 border-purple-200',
  NOT_REQUIRED: 'bg-slate-50 text-slate-400 border-slate-200',
  COVERAGE_GAP: 'bg-amber-50 text-amber-800 border-amber-300',
};

const SHORT_STATUS_LABEL = {
  WORKING: 'WORK',
  WEEKLY_OFF: 'OFF',
  LEAVE: 'LEAVE',
  PUBLIC_HOLIDAY: 'HOLIDAY',
  COMP_OFF: 'COMP-OFF',
  NOT_REQUIRED: '—',
};

export function RosterCalendarPage() {
  const { isAdmin, isEmployee } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const now = new Date();

  const [month, setMonth] = useState(
    Number(searchParams.get('month')) || now.getUTCMonth() + 1
  );
  const [year, setYear] = useState(
    Number(searchParams.get('year')) || now.getUTCFullYear()
  );
  const [viewMode, setViewMode] = useState('MONTHLY'); // MONTHLY | WEEKLY
  const [weekIndex, setWeekIndex] = useState(0);
  const [perspective, setPerspective] = useState('COMPANY'); // COMPANY | POD | BRAND | PROCESS | EMPLOYEE

  const [filters, setFilters] = useState({
    podId: '',
    brandId: '',
    processId: '',
    employeeId: '',
  });

  const [roster, setRoster] = useState(null);
  const [conflicts, setConflicts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [pods, setPods] = useState([]);
  const [brands, setBrands] = useState([]);
  const [processes, setProcesses] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [editTarget, setEditTarget] = useState(null);

  const loadMasterFilters = async () => {
    if (isEmployee) return;
    try {
      const [pRes, bRes, prRes, eRes] = await Promise.all([
        podService.list({ limit: 100 }),
        brandService.list({ limit: 100 }),
        processService.list({ limit: 100 }),
        employeeService.list({ limit: 100 }),
      ]);
      setPods(pRes.items || []);
      setBrands(bRes.items || []);
      setProcesses(prRes.items || []);
      setEmployees(eRes.items || []);
    } catch {
      // Ignore secondary lookup failures
    }
  };

  const loadRoster = async () => {
    setLoading(true);
    try {
      const params = { month, year };
      if (filters.podId) params.podId = filters.podId;
      if (filters.brandId) params.brandId = filters.brandId;
      if (filters.processId) params.processId = filters.processId;
      if (filters.employeeId) params.employeeId = filters.employeeId;

      const res = await rosterService.list(params);
      setRoster(res.roster || null);
      setConflicts(res.conflicts || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMasterFilters();
  }, [isEmployee]);

  useEffect(() => {
    loadRoster();
  }, [month, year, filters.podId, filters.brandId, filters.processId, filters.employeeId]);

  const monthDays = useMemo(() => {
    const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const list = [];
    for (let d = 1; d <= total; d += 1) {
      const dt = new Date(Date.UTC(year, month - 1, d));
      const key = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      list.push({
        day: d,
        weekday: WEEKDAY_SHORT[dt.getUTCDay()],
        isSunday: dt.getUTCDay() === 0,
        key,
      });
    }
    return list;
  }, [month, year]);

  const visibleDays = useMemo(() => {
    if (viewMode === 'MONTHLY') return monthDays;
    const start = weekIndex * 7;
    return monthDays.slice(start, start + 7);
  }, [monthDays, viewMode, weekIndex]);

  // Group entries by employee -> dateKey -> entries[]
  const { employeeRows, cellMap, gapByDate } = useMemo(() => {
    const empMap = new Map();
    const map = new Map();

    for (const entry of roster?.entries || []) {
      const empObj = entry.employeeId;
      const empId = String(empObj?._id || empObj);
      if (!empMap.has(empId)) {
        empMap.set(empId, {
          _id: empId,
          fullName: empObj?.fullName || 'Employee',
          employeeCode: empObj?.employeeCode || '',
        });
      }
      const dateKey = String(entry.date).slice(0, 10);
      const cellKey = `${empId}|${dateKey}`;
      if (!map.has(cellKey)) map.set(cellKey, []);
      map.get(cellKey).push(entry);
    }

    const gapMap = new Map();
    for (const c of conflicts) {
      if (
        c.resolutionStatus === 'RESOLVED' ||
        c.resolutionStatus === 'OVERRIDDEN'
      ) {
        continue;
      }
      if (
        c.conflictType === 'NO_COVERAGE' ||
        c.conflictType === 'INSUFFICIENT_STAFFING' ||
        c.conflictType === 'PROCESS_GAP_MULTI_BRAND'
      ) {
        const dk = String(c.date).slice(0, 10);
        if (!gapMap.has(dk)) gapMap.set(dk, []);
        gapMap.get(dk).push(c);
      }
    }

    const rows = Array.from(empMap.values()).sort((a, b) =>
      a.fullName.localeCompare(b.fullName)
    );

    return { employeeRows: rows, cellMap: map, gapByDate: gapMap };
  }, [roster, conflicts]);

  return (
    <div className="space-y-5">
      {/* Controls & Perspective Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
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

            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setViewMode('MONTHLY')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  viewMode === 'MONTHLY' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setViewMode('WEEKLY')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  viewMode === 'WEEKLY' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Weekly
              </button>
            </div>

            {viewMode === 'WEEKLY' && (
              <select
                value={weekIndex}
                onChange={(e) => setWeekIndex(Number(e.target.value))}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {[0, 1, 2, 3, 4].map((w) => (
                  <option key={w} value={w}>
                    Week {w + 1} (Days {w * 7 + 1}–{Math.min((w + 1) * 7, monthDays.length)})
                  </option>
                ))}
              </select>
            )}
          </div>

          {roster && (
            <div className="flex items-center gap-3 text-xs">
              <StatusBadge status={roster.status} />
              <span className="text-slate-600">
                Coverage: <strong>{roster.summary?.coveragePercentage ?? 0}%</strong>
              </span>
            </div>
          )}
        </div>

        {!isEmployee && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            <select
              value={perspective}
              onChange={(e) => {
                setPerspective(e.target.value);
                setFilters({ podId: '', brandId: '', processId: '', employeeId: '' });
              }}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-slate-50"
            >
              <option value="COMPANY">Company-Wide View</option>
              <option value="POD">Pod-Wise View</option>
              <option value="BRAND">Brand-Wise View</option>
              <option value="PROCESS">Process-Wise View</option>
              <option value="EMPLOYEE">Employee-Wise View</option>
            </select>

            <select
              value={filters.podId}
              onChange={(e) => setFilters((f) => ({ ...f, podId: e.target.value }))}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Pods</option>
              {pods.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.podName}
                </option>
              ))}
            </select>

            <select
              value={filters.brandId}
              onChange={(e) => setFilters((f) => ({ ...f, brandId: e.target.value }))}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Brands</option>
              {brands.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.brandName}
                </option>
              ))}
            </select>

            <select
              value={filters.processId}
              onChange={(e) => setFilters((f) => ({ ...f, processId: e.target.value }))}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Processes</option>
              {processes.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.processName}
                </option>
              ))}
            </select>

            <select
              value={filters.employeeId}
              onChange={(e) => setFilters((f) => ({ ...f, employeeId: e.target.value }))}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Employees</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Color Legend */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-[11px] font-medium">
          <span className="px-2 py-0.5 rounded border bg-emerald-50 text-emerald-800 border-emerald-200">
            WORK
          </span>
          <span className="px-2 py-0.5 rounded border bg-slate-100 text-slate-700 border-slate-200">
            WEEKLY OFF
          </span>
          <span className="px-2 py-0.5 rounded border bg-rose-50 text-rose-800 border-rose-200">
            LEAVE
          </span>
          <span className="px-2 py-0.5 rounded border bg-sky-50 text-sky-800 border-sky-200">
            PUBLIC HOLIDAY
          </span>
          <span className="px-2 py-0.5 rounded border bg-purple-50 text-purple-800 border-purple-200">
            COMP-OFF
          </span>
          <span className="px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-300">
            COVERAGE GAP
          </span>
          {isAdmin && (
            <span className="text-slate-500 ml-auto">
              Click any cell to edit & preview live validation impact
            </span>
          )}
        </div>
      </div>

      {/* Coverage Gaps Alert Strip */}
      {gapByDate.size > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-amber-900 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" />
            Coverage Gaps Detected ({Array.from(gapByDate.values()).flat().length}):
          </span>
          {Array.from(gapByDate.entries())
            .slice(0, 8)
            .map(([dk, items]) => (
              <span
                key={dk}
                className="px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-900"
              >
                {dk.slice(5)}: {items.map((i) => `${i.brandId?.brandCode || ''} ${i.processId?.processCode || ''}`).join(', ')}
              </span>
            ))}
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading roster schedule..." />
      ) : !roster ? (
        <EmptyState
          title={`No roster generated for ${MONTHS[month - 1]} ${year}`}
          description="Admins can generate a monthly draft from the Generate Roster page."
        />
      ) : employeeRows.length === 0 ? (
        <EmptyState
          title="No matching roster entries"
          description="Try clearing one of your Brand, Process, Pod, or Employee filters."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 text-left font-semibold text-slate-700 border-r border-slate-200 min-w-[170px]">
                    Employee
                  </th>
                  {visibleDays.map((d) => {
                    const hasGap = gapByDate.has(d.key);
                    return (
                      <th
                        key={d.key}
                        className={`px-2 py-2 text-center font-medium border-r border-slate-100 min-w-[96px] ${
                          hasGap
                            ? 'bg-amber-50 text-amber-900'
                            : d.isSunday
                              ? 'bg-slate-100/70 text-slate-600'
                              : 'text-slate-700'
                        }`}
                      >
                        <div className="font-semibold">{d.day}</div>
                        <div className="text-[10px] text-slate-500">{d.weekday}</div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employeeRows.map((emp) => (
                  <tr key={emp._id} className="hover:bg-slate-50/40">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 border-r border-slate-200">
                      <p className="font-medium text-slate-900 truncate">
                        {emp.fullName}
                      </p>
                      <p className="text-[10px] text-slate-500">{emp.employeeCode}</p>
                    </td>
                    {visibleDays.map((d) => {
                      const entries = cellMap.get(`${emp._id}|${d.key}`) || [];
                      return (
                        <td
                          key={d.key}
                          className="p-1 border-r border-slate-100 align-top"
                        >
                          <div className="space-y-1">
                            {entries.length === 0 ? (
                              isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditTarget({
                                      employee: emp,
                                      dateKey: d.key,
                                      entry: null,
                                    })
                                  }
                                  className="w-full py-1.5 rounded border border-dashed border-slate-200 text-slate-400 hover:border-slate-400 hover:text-slate-600 flex items-center justify-center"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              ) : (
                                <div className="text-center text-slate-300 py-1">—</div>
                              )
                            ) : (
                              entries.map((entry, idx) => {
                                const cls =
                                  CELL_STYLES[entry.status] ||
                                  CELL_STYLES.NOT_REQUIRED;
                                return (
                                  <button
                                    key={entry._id || idx}
                                    type="button"
                                    disabled={!isAdmin}
                                    onClick={() =>
                                      isAdmin &&
                                      setEditTarget({
                                        employee: emp,
                                        dateKey: d.key,
                                        entry,
                                      })
                                    }
                                    className={`w-full text-left px-1.5 py-1 rounded border text-[10px] leading-tight ${cls} ${
                                      entry.needsRevalidation
                                        ? 'ring-2 ring-amber-500'
                                        : ''
                                    } ${isAdmin ? 'hover:opacity-85 cursor-pointer' : 'cursor-default'}`}
                                  >
                                    <div className="font-semibold flex items-center justify-between gap-1">
                                      <span>
                                        {entry.status === 'WORKING'
                                          ? `${entry.brandId?.brandCode || 'BR'} • ${entry.processId?.processCode || 'PR'}`
                                          : SHORT_STATUS_LABEL[entry.status] || entry.status}
                                      </span>
                                      {entry.isManuallyEdited && (
                                        <span title="Manually edited">*</span>
                                      )}
                                    </div>
                                    {entry.status === 'WORKING' && entry.shift?.startTime && (
                                      <div className="text-[9px] opacity-80">
                                        {entry.shift.startTime}–{entry.shift.endTime}
                                      </div>
                                    )}
                                  </button>
                                );
                              })
                            )}
                            {isAdmin &&
                              entries.some((e) => e.status === 'WORKING') && (
                                <button
                                  type="button"
                                  title="Add another shift on this date"
                                  onClick={() =>
                                    setEditTarget({
                                      employee: emp,
                                      dateKey: d.key,
                                      entry: null,
                                    })
                                  }
                                  className="w-full py-0.5 rounded border border-dashed border-slate-200 text-slate-400 hover:border-slate-400 hover:text-slate-600 flex items-center justify-center"
                                >
                                  <Plus className="h-2.5 w-2.5" />
                                </button>
                              )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <EntryEditModal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        rosterId={roster?._id}
        rosterStatus={roster?.status}
        target={editTarget}
        brands={brands}
        processes={processes}
        onSaved={loadRoster}
      />
    </div>
  );
}
