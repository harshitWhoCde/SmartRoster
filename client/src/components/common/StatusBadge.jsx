const BADGE_VARIANTS = {
  WORKING: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PUBLISHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  WEEKLY_OFF: 'bg-slate-100 text-slate-700 border-slate-200',
  NOT_REQUIRED: 'bg-slate-100 text-slate-600 border-slate-200',
  INACTIVE: 'bg-slate-100 text-slate-600 border-slate-200',
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',

  LEAVE: 'bg-rose-50 text-rose-700 border-rose-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200',

  PUBLIC_HOLIDAY: 'bg-sky-50 text-sky-700 border-sky-200',
  UNDER_REVIEW: 'bg-sky-50 text-sky-700 border-sky-200',
  ACKNOWLEDGED: 'bg-sky-50 text-sky-700 border-sky-200',

  COMP_OFF: 'bg-purple-50 text-purple-700 border-purple-200',
  OVERRIDDEN: 'bg-purple-50 text-purple-700 border-purple-200',

  COVERAGE_GAP: 'bg-amber-50 text-amber-800 border-amber-200',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  HIGH: 'bg-amber-50 text-amber-800 border-amber-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  OPEN: 'bg-amber-50 text-amber-800 border-amber-200',
  NEEDS_REVALIDATION: 'bg-amber-50 text-amber-800 border-amber-200',

  LOW: 'bg-slate-50 text-slate-600 border-slate-200',
};

export function StatusBadge({ status, label }) {
  const normalized = String(status || '').toUpperCase();
  const style =
    BADGE_VARIANTS[normalized] || 'bg-slate-100 text-slate-700 border-slate-200';

  const display =
    label || normalized.replace(/_/g, ' ') || 'UNKNOWN';

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style}`}
    >
      {display}
    </span>
  );
}
