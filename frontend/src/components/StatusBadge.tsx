interface StatusBadgeProps {
  status: string
}

const BADGE_MAP: Record<string, string> = {
  Confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Ready: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Unclear: 'bg-amber-50 text-amber-800 border-amber-200',
  'In Review': 'bg-brand-50 text-brand-700 border-brand-200',
  'Needs Clarification': 'bg-amber-50 text-amber-800 border-amber-200',
  Missing: 'bg-rose-50 text-rose-700 border-rose-200',
  'To Be Confirmed': 'bg-slate-100 text-slate-700 border-slate-300',
  High: 'bg-rose-50 text-rose-700 border-rose-200',
  Medium: 'bg-amber-50 text-amber-800 border-amber-200',
  Low: 'bg-sky-50 text-sky-700 border-sky-200',
  demo: 'bg-brand-50 text-brand-700 border-brand-200',
  live_ai: 'bg-emerald-50 text-emerald-700 border-emerald-200',
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const classes =
    BADGE_MAP[status] ?? 'bg-slate-100 text-slate-700 border-slate-200'
  const label =
    status === 'demo' ? 'Demo Mode' : status === 'live_ai' ? 'Live AI' : status

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight ${classes}`}
    >
      {label}
    </span>
  )
}
