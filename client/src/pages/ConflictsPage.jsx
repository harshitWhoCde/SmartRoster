import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Send,
  Unlock,
} from 'lucide-react';
import { conflictService } from '../services/conflictService';
import { rosterService } from '../services/rosterService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/StatusBadge';
import { DataTable } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { ChangeManagementPanel } from '../components/roster/ChangeManagementPanel';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function ConflictsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const now = new Date();

  const [filters, setFilters] = useState({
    month: now.getUTCMonth() + 1,
    year: now.getUTCFullYear(),
    severity: '',
    resolutionStatus: '',
    conflictType: '',
    page: 1,
  });

  const [data, setData] = useState({
    items: [],
    stats: { total: 0, openCount: 0, criticalUnresolvedCount: 0 },
    pagination: null,
  });
  const [rosterMeta, setRosterMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [validating, setValidating] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [selectedConflict, setSelectedConflict] = useState(null);
  const [resolutionStatus, setResolutionStatus] = useState('RESOLVED');
  const [resolutionNote, setResolutionNote] = useState('');

  const loadConflictsAndRoster = async (next = filters) => {
    setLoading(true);
    try {
      const params = {
        month: next.month,
        year: next.year,
        page: next.page,
        limit: 20,
      };
      if (next.severity) params.severity = next.severity;
      if (next.resolutionStatus) params.resolutionStatus = next.resolutionStatus;
      if (next.conflictType) params.conflictType = next.conflictType;

      const [conflictRes, rosterRes] = await Promise.all([
        conflictService.list(params),
        rosterService.list({ month: next.month, year: next.year }),
      ]);
      setData(conflictRes);
      setRosterMeta(rosterRes.roster || null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConflictsAndRoster(filters);
  }, [
    filters.month,
    filters.year,
    filters.severity,
    filters.resolutionStatus,
    filters.conflictType,
    filters.page,
  ]);

  const handleRevalidate = async () => {
    if (!rosterMeta?._id) return;
    setValidating(true);
    try {
      const res = await rosterService.validate(rosterMeta._id);
      toast.info(
        res.isPublishable
          ? 'Validation passed: zero blocking conflicts!'
          : `${res.blockingConflictsCount} blocking conflict(s) detected`
      );
      loadConflictsAndRoster(filters);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setValidating(false);
    }
  };

  const handlePublish = async () => {
    if (!rosterMeta?._id) return;
    setPublishing(true);
    try {
      await rosterService.publish(rosterMeta._id);
      toast.success('Roster published successfully');
      loadConflictsAndRoster(filters);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPublishing(false);
    }
  };

  const handleUnpublish = async () => {
    if (!rosterMeta?._id) return;
    try {
      await rosterService.unpublish(rosterMeta._id);
      toast.success('Roster unlocked to DRAFT');
      loadConflictsAndRoster(filters);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openResolveModal = (conflict) => {
    setSelectedConflict(conflict);
    setResolutionStatus(
      conflict.resolutionStatus === 'OPEN' ? 'ACKNOWLEDGED' : conflict.resolutionStatus
    );
    setResolutionNote(conflict.resolutionNote || '');
  };

  const submitResolution = async (e) => {
    e.preventDefault();
    if (!selectedConflict) return;
    try {
      await conflictService.resolve(selectedConflict._id, {
        resolutionStatus,
        resolutionNote,
      });
      toast.success(`Conflict updated to ${resolutionStatus}`);
      setSelectedConflict(null);
      loadConflictsAndRoster(filters);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'date',
      header: 'Date',
      render: (row) => (
        <span className="font-medium text-slate-900">
          {String(row.date).slice(0, 10)}
        </span>
      ),
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (row) => <StatusBadge status={row.severity} />,
    },
    {
      key: 'conflictType',
      header: 'Type',
      render: (row) => (
        <span className="text-xs font-medium text-slate-800">
          {row.conflictType.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      key: 'scope',
      header: 'Brand / Process / Employee',
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-slate-900">
            {row.brandId?.brandName || '-'} • {row.processId?.processName || '-'}
          </p>
          <p className="text-slate-500">
            {row.employeeId?.fullName || 'Unstaffed slot'}
          </p>
        </div>
      ),
    },
    {
      key: 'explanation',
      header: 'Details & Suggested Action',
      cellClassName: 'whitespace-normal max-w-md',
      render: (row) => (
        <div className="text-xs space-y-1">
          <p className="text-slate-800">{row.explanation}</p>
          {row.suggestedAction && (
            <p className="text-sky-700 font-medium">{row.suggestedAction}</p>
          )}
        </div>
      ),
    },
    {
      key: 'resolutionStatus',
      header: 'Resolution',
      render: (row) => <StatusBadge status={row.resolutionStatus} />,
    },
    {
      key: 'actions',
      header: 'Action',
      render: (row) => (
        <button
          type="button"
          onClick={() => openResolveModal(row)}
          className="text-xs font-medium text-slate-800 hover:text-slate-950 underline"
        >
          Review / Resolve
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={filters.month}
            onChange={(e) =>
              setFilters((f) => ({ ...f, month: Number(e.target.value), page: 1 }))
            }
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
            value={filters.year}
            onChange={(e) =>
              setFilters((f) => ({ ...f, year: Number(e.target.value), page: 1 }))
            }
            className="w-24 px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />

          {rosterMeta && <StatusBadge status={rosterMeta.status} />}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {rosterMeta && (
            <button
              type="button"
              onClick={handleRevalidate}
              disabled={validating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg"
            >
              <RefreshCw className={`h-4 w-4 ${validating ? 'animate-spin' : ''}`} />
              Re-run Validation
            </button>
          )}

          {isAdmin && rosterMeta && rosterMeta.status !== 'PUBLISHED' && (
            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {publishing ? 'Publishing...' : 'Publish Roster'}
            </button>
          )}

          {isAdmin && rosterMeta?.status === 'PUBLISHED' && (
            <button
              type="button"
              onClick={handleUnpublish}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border border-amber-300 bg-amber-50 text-amber-800 rounded-lg"
            >
              <Unlock className="h-4 w-4" /> Unlock Draft
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Matching Conflicts"
          value={data.stats?.total ?? 0}
          icon={AlertTriangle}
          tone="slate"
        />
        <StatCard
          title="Open Conflicts"
          value={data.stats?.openCount ?? 0}
          icon={ShieldAlert}
          tone={(data.stats?.openCount ?? 0) > 0 ? 'amber' : 'emerald'}
        />
        <StatCard
          title="Critical Unresolved"
          value={data.stats?.criticalUnresolvedCount ?? 0}
          subtitle="Blocks publishing until resolved/overridden"
          icon={CheckCircle2}
          tone={(data.stats?.criticalUnresolvedCount ?? 0) > 0 ? 'rose' : 'emerald'}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <select
          value={filters.severity}
          onChange={(e) =>
            setFilters((f) => ({ ...f, severity: e.target.value, page: 1 }))
          }
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Severities</option>
          <option value="CRITICAL">CRITICAL</option>
          <option value="HIGH">HIGH</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="LOW">LOW</option>
        </select>

        <select
          value={filters.resolutionStatus}
          onChange={(e) =>
            setFilters((f) => ({ ...f, resolutionStatus: e.target.value, page: 1 }))
          }
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Resolution States</option>
          <option value="OPEN">OPEN</option>
          <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="OVERRIDDEN">OVERRIDDEN</option>
        </select>

        <select
          value={filters.conflictType}
          onChange={(e) =>
            setFilters((f) => ({ ...f, conflictType: e.target.value, page: 1 }))
          }
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Conflict Types</option>
          <option value="NO_COVERAGE">No Coverage</option>
          <option value="INSUFFICIENT_STAFFING">Insufficient Staffing</option>
          <option value="PROCESS_GAP_MULTI_BRAND">Process Gap (Multi-Brand)</option>
          <option value="LEAVE_CONFLICT">Leave Conflict</option>
          <option value="OVERLAPPING_SHIFTS">Overlapping Shifts</option>
          <option value="WEEKLY_OFF_VIOLATION">Weekly Off Violation</option>
          <option value="NEEDS_REVALIDATION">Needs Revalidation</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={data.items}
        loading={loading}
        pagination={data.pagination}
        onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
        emptyTitle="No scheduling conflicts"
        emptyDescription="No conflicts match the selected month and filter criteria."
      />

      <ChangeManagementPanel
        rosterId={rosterMeta?._id}
        onUpdated={() => loadConflictsAndRoster(filters)}
      />

      <Modal
        isOpen={Boolean(selectedConflict)}
        onClose={() => setSelectedConflict(null)}
        title="Review & Resolve Conflict"
      >
        {selectedConflict && (
          <form onSubmit={submitResolution} className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p className="font-semibold text-slate-900">
                {String(selectedConflict.date).slice(0, 10)} •{' '}
                {selectedConflict.conflictType.replace(/_/g, ' ')}
              </p>
              <p className="text-slate-700">{selectedConflict.explanation}</p>
              {selectedConflict.suggestedReplacementIds?.length > 0 && (
                <p className="text-sky-700 font-medium">
                  Qualified Backups:{' '}
                  {selectedConflict.suggestedReplacementIds
                    .map((emp) => `${emp.fullName} (${emp.employeeCode})`)
                    .join(', ')}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Resolution Status
              </label>
              <select
                value={resolutionStatus}
                onChange={(e) => setResolutionStatus(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="ACKNOWLEDGED">Acknowledge (Under Review)</option>
                <option value="RESOLVED">Mark Resolved (Fixed on Calendar)</option>
                {isAdmin && (
                  <option value="OVERRIDDEN">
                    Authorize Override (Admin Exception)
                  </option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Resolution / Override Note{' '}
                {resolutionStatus === 'OVERRIDDEN' && '(required, min 5 chars)'}
              </label>
              <textarea
                rows={3}
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="Document corrective action or operational justification..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedConflict(null)}
                className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg"
              >
                Save Resolution
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
