export default function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'blue',
}) {
  const accentMap = {
    blue: 'border-l-blue-600 text-blue-700 bg-blue-50',
    navy: 'border-l-slate-800 text-slate-800 bg-slate-100',
    red: 'border-l-rose-600 text-rose-700 bg-rose-50',
    emerald: 'border-l-emerald-600 text-emerald-700 bg-emerald-50',
    amber: 'border-l-amber-600 text-amber-700 bg-amber-50',
  }

  const borderClass = accentMap[accent]?.split(' ')[0] || 'border-l-blue-600'
  const iconStyle = accentMap[accent]?.split(' ').slice(1).join(' ') || 'text-blue-700 bg-blue-50'

  return (
    <div
      className={`rounded-xl border border-slate-200 border-l-4 ${borderClass} bg-white p-4 shadow-xs transition-shadow hover:shadow-md`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            {title}
          </p>
          <p className="mt-1.5 truncate text-2xl font-bold text-slate-900">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        {Icon && (
          <div className={`shrink-0 rounded-lg p-2.5 ${iconStyle}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  )
}
