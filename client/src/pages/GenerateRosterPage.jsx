import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wand2, CalendarDays, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { rosterService } from '../services/rosterService';
import { useToast } from '../context/ToastContext';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/StatusBadge';
import { DataTable } from '../components/common/DataTable';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function GenerateRosterPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const now = new Date();
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [year, setYear] = useState(now.getUTCFullYear());
  const [regenerate, setRegenerate] = useState(true);
  const [preserveManualEdits, setPreserveManualEdits] = useState(true);
  const [generating, setGenerating] = useState(false);

  const [lastResult, setLastResult] = useState(null);
  const [rosters, setRosters] = useState([]);
  const [loadingList, setLoadingList] = useState(true);

  const loadRosterList = async () => {
    setLoadingList(true);
    try {
      const res = await rosterService.list();
      setRosters(res.rosters || []);
    } catch {
      // Ignore initial empty state
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadRosterList();
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const generated = await rosterService.generate({
        month: Number(month),
        year: Number(year),
        regenerate,
        preserveManualEdits,
      });
      const details = await rosterService.getById(generated.rosterId);
      setLastResult({ ...generated, conflicts: details.conflicts || [] });
      toast.success(
        `Roster generated for ${MONTHS[month - 1]} ${year} (${generated.summary.coveragePercentage}% coverage)`
      );
      loadRosterList();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const rosterColumns = [
    {
      key: 'period',
      header: 'Month / Year',
      render: (row) => (
        <span className="font-medium text-slate-900">
          {MONTHS[row.month - 1]} {row.year}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'coverage',
      header: 'Coverage',
      render: (row) => `${row.summary?.coveragePercentage ?? 0}%`,
    },
    {
      key: 'conflicts',
      header: 'Open Conflicts',
      render: (row) => (
        <span
          className={
            row.summary?.openConflictsCount > 0
              ? 'font-semibold text-rose-600'
              : 'text-emerald-700 font-medium'
          }
        >
          {row.summary?.openConflictsCount ?? 0}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Open',
      render: (row) => (
        <button
          type="button"
          onClick={() =>
            navigate(`/roster-calendar?month=${row.month}&year=${row.year}`)
          }
          className="text-xs font-medium text-sky-700 hover:underline"
        >
          View Calendar
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleGenerate}
        className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Automatic Monthly Roster Generator
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Evaluates operating calendars, active assignments, approved leaves, weekly offs,
            shift overlaps, and fairness scoring to build a validated draft roster.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Month
            </label>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {MONTHS.map((label, idx) => (
                <option key={label} value={idx + 1}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Year
            </label>
            <input
              type="number"
              min="2020"
              max="2100"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="space-y-2 text-xs text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={regenerate}
                onChange={(e) => setRegenerate(e.target.checked)}
              />
              Regenerate existing draft
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={preserveManualEdits}
                onChange={(e) => setPreserveManualEdits(e.target.checked)}
              />
              Preserve manual edits
            </label>
          </div>

          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg disabled:opacity-60"
          >
            <Wand2 className="h-4 w-4" />
            {generating ? 'Generating...' : 'Generate Roster'}
          </button>
        </div>
      </form>

      {lastResult && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Coverage Achieved"
              value={`${lastResult.summary.coveragePercentage}%`}
              subtitle={`Status: ${lastResult.status}`}
              icon={CheckCircle2}
              tone={lastResult.summary.coveragePercentage === 100 ? 'emerald' : 'amber'}
            />
            <StatCard
              title="Working Shifts"
              value={lastResult.summary.workingCount}
              subtitle={`${lastResult.summary.totalEntries} total daily records`}
              icon={CalendarDays}
              tone="sky"
            />
            <StatCard
              title="Offs / Leaves / Holidays"
              value={`${lastResult.summary.weeklyOffCount} / ${lastResult.summary.leaveCount + lastResult.summary.compOffCount} / ${lastResult.summary.holidayCount}`}
              subtitle="Weekly off / Leave+Comp / Holiday"
              icon={CalendarDays}
              tone="slate"
            />
            <StatCard
              title="Detected Conflicts"
              value={lastResult.conflictsCount}
              subtitle="Requires review before publishing"
              icon={AlertTriangle}
              tone={lastResult.conflictsCount > 0 ? 'rose' : 'emerald'}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Generated Conflicts & Coverage Gaps ({lastResult.conflicts.length})
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/roster-calendar?month=${month}&year=${year}`)}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
                >
                  Open Roster Calendar
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/conflicts')}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg"
                >
                  Manage Conflicts
                </button>
              </div>
            </div>

            {lastResult.conflicts.length === 0 ? (
              <p className="text-sm text-emerald-700">
                Zero scheduling conflicts! This roster satisfies all mandatory coverage rules.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {lastResult.conflicts.slice(0, 20).map((c) => (
                  <div key={c._id} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        {String(c.date).slice(0, 10)} • {c.brandId?.brandName || '-'} (
                        {c.processId?.processName || '-'})
                      </p>
                      <p className="text-xs text-slate-700 mt-0.5">{c.explanation}</p>
                      {c.suggestedAction && (
                        <p className="text-[11px] text-sky-700 mt-0.5">{c.suggestedAction}</p>
                      )}
                    </div>
                    <StatusBadge status={c.severity} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Generated Monthly Rosters</h3>
        <DataTable
          columns={rosterColumns}
          data={rosters}
          loading={loadingList}
          emptyTitle="No rosters generated yet"
          emptyDescription="Select a month and year above to run the scheduling engine."
        />
      </div>
    </div>
  );
}
