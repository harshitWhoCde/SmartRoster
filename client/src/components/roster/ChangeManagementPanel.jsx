import { useEffect, useState } from 'react';
import { History, RefreshCcw, UserCheck } from 'lucide-react';
import { rosterService } from '../../services/rosterService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../common/StatusBadge';

export function ChangeManagementPanel({ rosterId, onUpdated }) {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [impactedItems, setImpactedItems] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [selectedBackup, setSelectedBackup] = useState({});
  const [applyingId, setApplyingId] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadChangeData = async () => {
    if (!rosterId) return;
    setLoading(true);
    try {
      const [planRes, logRes] = await Promise.all([
        rosterService.getRevalidationPlan(rosterId),
        rosterService.getAuditLogs(rosterId),
      ]);
      setImpactedItems(planRes.impactedItems || []);
      setAuditLogs(logRes.logs || []);
    } catch {
      // Ignore if roster has no audit/revalidation items yet
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChangeData();
  }, [rosterId]);

  const handleApplyRevalidation = async (item) => {
    setApplyingId(item.entryId);
    try {
      const backupId = selectedBackup[item.entryId] || null;
      await rosterService.revalidateAffected(rosterId, {
        entryId: item.entryId,
        replacementEmployeeId: backupId,
      });
      toast.success(
        backupId
          ? 'Entry revalidated & replacement assigned'
          : 'Entry marked as leave & coverage rechecked'
      );
      await loadChangeData();
      onUpdated?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setApplyingId(null);
    }
  };

  if (!rosterId) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Targeted Revalidation Queue */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <RefreshCcw className="h-4 w-4 text-amber-600" />
            Impacted Shifts Needing Revalidation ({impactedItems.length})
          </h3>
          {loading && <span className="text-xs text-slate-400">Refreshing...</span>}
        </div>

        {impactedItems.length === 0 ? (
          <p className="text-xs text-slate-500">
            No shifts are currently pending revalidation after leave approvals.
          </p>
        ) : (
          <div className="space-y-3">
            {impactedItems.map((item) => (
              <div
                key={item.entryId}
                className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/50 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {item.employee?.fullName} — {item.brand?.brandName} (
                      {item.process?.processName})
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      Date: <strong>{item.date}</strong> • Approved{' '}
                      {item.leaveType.replace(/_/g, ' ')} • Shift:{' '}
                      {item.shift?.startTime}–{item.shift?.endTime}
                    </p>
                  </div>
                  <StatusBadge status="NEEDS_REVALIDATION" />
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedBackup[item.entryId] || ''}
                      onChange={(e) =>
                        setSelectedBackup((prev) => ({
                          ...prev,
                          [item.entryId]: e.target.value,
                        }))
                      }
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">
                        Mark Leave Only (Flag Gap if Uncovered)
                      </option>
                      {item.suggestedBackups.map((b) => (
                        <option key={b._id} value={b._id}>
                          {b.fullName} ({b.employeeCode}) — {b.matchReason}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={applyingId === item.entryId}
                      onClick={() => handleApplyRevalidation(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {applyingId === item.entryId ? 'Applying...' : 'Revalidate'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit History Timeline */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" />
          Roster Change & Audit History ({auditLogs.length})
        </h3>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No change history recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div key={log._id} className="py-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">
                    {log.action.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-slate-600">{log.reason}</p>
                <p className="text-[11px] text-slate-500">
                  By: {log.performedBy?.name || 'System'}
                  {log.affectedEmployeeId
                    ? ` • Employee: ${log.affectedEmployeeId.fullName}`
                    : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
