import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye } from 'lucide-react';
import { rosterService } from '../../services/rosterService';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

const ENTRY_STATUSES = [
  'WORKING',
  'WEEKLY_OFF',
  'LEAVE',
  'COMP_OFF',
  'PUBLIC_HOLIDAY',
  'NOT_REQUIRED',
];

export function EntryEditModal({
  isOpen,
  onClose,
  rosterId,
  rosterStatus,
  target,
  brands = [],
  processes = [],
  onSaved,
}) {
  const toast = useToast();
  const [status, setStatus] = useState('WORKING');
  const [brandId, setBrandId] = useState('');
  const [processId, setProcessId] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [overrideApproved, setOverrideApproved] = useState(false);
  const [allowPublishedEdit, setAllowPublishedEdit] = useState(false);
  const [reason, setReason] = useState('');

  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [impact, setImpact] = useState(null);

  useEffect(() => {
    if (!target) return;
    setStatus(target.entry?.status || 'WORKING');
    setBrandId(target.entry?.brandId?._id || target.entry?.brandId || '');
    setProcessId(target.entry?.processId?._id || target.entry?.processId || '');
    setStartTime(target.entry?.shift?.startTime || '09:00');
    setEndTime(target.entry?.shift?.endTime || '18:00');
    setOverrideApproved(Boolean(target.entry?.overrideApproved));
    setAllowPublishedEdit(false);
    setReason('');
    setImpact(null);
  }, [target]);

  if (!target) return null;

  const buildPayload = () => ({
    entryId: target.entry?._id || null,
    employeeId: target.employee._id,
    date: target.dateKey,
    status,
    brandId: status === 'WORKING' ? brandId || null : null,
    processId: status === 'WORKING' ? processId || null : null,
    shift:
      status === 'WORKING'
        ? { startTime, endTime }
        : { startTime: '', endTime: '' },
    overrideApproved,
    allowPublishedEdit,
    reason,
  });

  const handlePreview = async () => {
    setPreviewing(true);
    try {
      const res = await rosterService.previewEntryEdit(rosterId, buildPayload());
      setImpact(res.impact);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPreviewing(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await rosterService.applyEntryEdit(rosterId, buildPayload());
      toast.success('Roster entry updated & revalidated');
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Edit Shift — ${target.employee.fullName} (${target.dateKey})`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Working Status
            </label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setImpact(null);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {ENTRY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Edit Reason
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Backfill for planned leave"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {status === 'WORKING' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Brand
              </label>
              <select
                value={brandId}
                onChange={(e) => {
                  setBrandId(e.target.value);
                  setImpact(null);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Brand...</option>
                {brands.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.brandName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Process
              </label>
              <select
                value={processId}
                onChange={(e) => {
                  setProcessId(e.target.value);
                  setImpact(null);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Process...</option>
                {processes.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.processName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Shift Start
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setImpact(null);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Shift End
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setImpact(null);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-4 text-xs text-slate-700">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={overrideApproved}
              onChange={(e) => {
                setOverrideApproved(e.target.checked);
                setImpact(null);
              }}
            />
            Approve weekly-off override for this day
          </label>

          {rosterStatus === 'PUBLISHED' && (
            <label className="inline-flex items-center gap-2 text-amber-800 font-medium">
              <input
                type="checkbox"
                checked={allowPublishedEdit}
                onChange={(e) => setAllowPublishedEdit(e.target.checked)}
              />
              Authorize edit on PUBLISHED roster
            </label>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePreview}
            disabled={previewing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-slate-50 hover:bg-slate-100 rounded-lg"
          >
            <Eye className="h-4 w-4" />
            {previewing ? 'Validating...' : 'Preview Validation Impact'}
          </button>
        </div>

        {impact && (
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">
                Targeted Validation Preview ({impact.date})
              </span>
              <span className="text-slate-600">
                New Month Coverage: <strong>{impact.summary?.coveragePercentage}%</strong>
              </span>
            </div>

            {impact.affectedBrandCoverage?.length > 0 && (
              <div>
                <p className="font-medium text-slate-700 mb-1">
                  Affected Brand / Process Coverage:
                </p>
                <div className="flex flex-wrap gap-2">
                  {impact.affectedBrandCoverage.map((cov) => (
                    <span
                      key={`${cov.brandId}-${cov.processId}`}
                      className={`px-2.5 py-1 rounded-md border ${
                        cov.isMet
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      {cov.brandName} ({cov.processName}): {cov.assigned}/{cov.required}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {impact.newlyCreatedConflicts?.length > 0 ? (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 space-y-1">
                <p className="font-semibold text-rose-800 flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Newly Created Conflicts ({impact.newlyCreatedConflicts.length})
                </p>
                {impact.newlyCreatedConflicts.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 text-rose-700">
                    <span>{c.explanation}</span>
                    <StatusBadge status={c.severity} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-emerald-700 flex items-center gap-1 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                No new conflicts introduced by this edit.
              </p>
            )}

            {impact.resolvedConflicts?.length > 0 && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                <p className="font-semibold">
                  Resolved Conflicts ({impact.resolvedConflicts.length})
                </p>
                {impact.resolvedConflicts.map((c, idx) => (
                  <p key={idx}>{c.explanation}</p>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Change'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
