export function RecordCard({ title, description, meta, onClick, actionLabel = 'View profile' }) {
  return (
    <button type="button" onClick={onClick} className="group flex min-w-0 flex-col items-start rounded-xl border border-border bg-card p-4 text-left transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
      <span className="w-full break-words font-head text-sm font-semibold text-ink">{title}</span>
      {description && <span className="mt-1 w-full break-words text-sm text-muted">{description}</span>}
      {meta && <span className="mt-2 w-full break-words text-xs text-muted">{meta}</span>}
      <span className="mt-4 text-xs font-semibold text-accent group-hover:underline">{actionLabel} &rarr;</span>
    </button>
  )
}

function formatValue(value) {
  if (value === null || value === undefined || value === '') return 'Not recorded'
  if (Array.isArray(value)) return value.length ? value.map(formatValue).join('; ') : 'None'
  if (typeof value === 'object') {
    const entries = Object.entries(value)
    return entries.length ? entries.map(([key, item]) => `${key.replaceAll('_', ' ')}: ${formatValue(item)}`).join('; ') : 'None'
  }
  return String(value)
}

export function ProfileDetails({ fields }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {fields.map(([name, value], index) => (
        <div key={`${name}:${index}`} className="min-w-0 rounded-lg border border-border bg-card p-4">
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{name}</dt>
          <dd className="mt-2 break-words text-sm text-ink">{formatValue(value)}</dd>
        </div>
      ))}
    </dl>
  )
}
