export function StatCard({ title, value, subtitle, icon: Icon, tone = 'slate' }) {
  const iconTone = {
    slate: 'bg-slate-100 text-slate-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    sky: 'bg-sky-50 text-sky-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
  }[tone] || 'bg-slate-100 text-slate-700';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500 truncate">
          {title}
        </p>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
          {value}
        </p>
        {subtitle && (
          <p className="mt-1 text-xs text-slate-500 truncate">{subtitle}</p>
        )}
      </div>
      {Icon && (
        <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${iconTone}`}>
          <Icon className="h-5 w-5" />
        </div>
      )}
    </div>
  );
}
