import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from './appShared'

export const DUTY_STATUS_META = {
  off_duty: { label: 'Off duty', short: 'OFF', color: '#94a3b8', row: 0 },
  sleeper_bed: { label: 'Sleeper berth', short: 'SB', color: '#818cf8', row: 1 },
  driving: { label: 'Driving', short: 'D', color: '#22c55e', row: 2 },
  on_duty: { label: 'On duty', short: 'ON', color: '#f59e0b', row: 3 },
  yard_move: { label: 'Yard move', short: 'YM', color: '#fb923c', row: 3 },
  personal_conveyance: { label: 'Personal conveyance', short: 'PC', color: '#cbd5e1', row: 0 },
}
export const DUTY_GRAPH_ROWS = ['off_duty', 'sleeper_bed', 'driving', 'on_duty']
export const SAFETY_TYPE_LABELS = {
  harsh_brake: 'Harsh braking',
  harsh_acceleration: 'Harsh acceleration',
  harsh_turn: 'Harsh cornering',
  speeding: 'Speeding',
  crash: 'Collision',
  rolling_stop: 'Rolling stop',
  distracted_driving: 'Distracted driving',
  seatbelt: 'Seatbelt',
}
export const SEVERITY_TONES = {
  critical: 'border-red-400/40 bg-red-500/10 text-red-300',
  high: 'border-red-400/40 bg-red-500/10 text-red-300',
  warning: 'border-accent-hot/40 bg-accent-hot/10 text-accent-hot',
  medium: 'border-accent-hot/40 bg-accent-hot/10 text-accent-hot',
  low: 'border-border bg-white/5 text-muted',
  info: 'border-border bg-white/5 text-muted',
}

export function dutyMeta(status) {
  return DUTY_STATUS_META[status] ?? DUTY_STATUS_META.off_duty
}

export function formatDurationMs(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—'
  const totalMinutes = Math.max(0, Math.round(Number(ms) / 60000))
  return `${Math.floor(totalMinutes / 60)}h ${String(totalMinutes % 60).padStart(2, '0')}m`
}

export function buildEldInsights(vehicle, clock) {
  if (!vehicle && !clock) return []

  const insights = []
  const label = vehicle?.truck_label || clock?.truck_label || 'This vehicle'
  const criticalFaults = Number(vehicle?.critical_faults ?? 0)
  const openFaults = Number(vehicle?.open_faults ?? 0)
  const fuel = Number(vehicle?.fuel_level_pct)
  const voltage = Number(vehicle?.battery_voltage)

  if (criticalFaults > 0 || vehicle?.health === 'critical') {
    insights.push({
      severity: 'critical',
      title: 'Review vehicle health before dispatch',
      detail: `${label} has a critical ELD health signal. Review fault codes and the latest inspection before assigning its next trip.`,
    })
  } else if (openFaults > 0) {
    insights.push({
      severity: 'warning',
      title: 'Open vehicle fault needs review',
      detail: `${label} has ${openFaults} open ELD fault${openFaults === 1 ? '' : 's'}. Check the diagnostic details before its next dispatch.`,
    })
  }

  if (Number.isFinite(fuel) && fuel < 20) {
    insights.push({
      severity: 'warning',
      title: 'Plan a fuel stop',
      detail: `${label} is reporting ${Math.round(fuel)}% fuel. Consider a refueling stop before the next leg.`,
    })
  }

  if (Number.isFinite(voltage) && voltage < 12.2) {
    insights.push({
      severity: 'warning',
      title: 'Check the vehicle electrical system',
      detail: `${label} is reporting ${voltage.toFixed(1)} V. Review the battery and charging system before the next dispatch.`,
    })
  }

  if (clock?.current_status === 'driving' && Number.isFinite(Number(clock.drive_remaining_ms))) {
    const driveRemaining = Number(clock.drive_remaining_ms)
    if (driveRemaining <= 60 * 60 * 1000) {
      insights.push({
        severity: driveRemaining <= 0 ? 'critical' : 'warning',
        title: driveRemaining <= 0 ? 'Driving limit reached' : 'Driving limit approaching',
        detail: `${clock.driver_name || label} has ${formatDurationMs(driveRemaining)} on the ELD drive clock. Review the next stop and dispatch timing.`,
      })
    }
  }

  if (insights.length === 0 && vehicle) {
    insights.push({
      severity: 'info',
      title: 'No priority ELD signals detected',
      detail: `${label} has no reported critical faults or low-fuel / low-voltage flags in the latest available ELD snapshot.`,
    })
  }

  return insights
    .sort((a, b) => ({ critical: 0, warning: 1, info: 2 }[a.severity] - { critical: 0, warning: 1, info: 2 }[b.severity]))
    .slice(0, 3)
}

export function formatUtc(iso, withDate = true) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const time = d.toISOString().slice(11, 16)
  if (!withDate) return `${time} UTC`
  return `${d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' })} ${time} UTC`
}

export function formatRelative(iso) {
  if (!iso) return 'never'
  const diff = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(diff)) return '—'
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}

export function formatNumber(value, digits = 0) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—'
  return Number(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function useEldData(token, path, { refreshMs } = {}) {
  const [state, setState] = useState({ data: null, loading: Boolean(path), error: '' })
  const load = useCallback(async () => {
    if (!token || !path) {
      setState({ data: null, loading: false, error: '' })
      return
    }
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const data = await apiRequest(path, { token })
      setState({ data, loading: false, error: '' })
    } catch (err) {
      setState((current) => ({ ...current, loading: false, error: err.message || 'Unable to load ELD data' }))
    }
  }, [token, path])

  useEffect(() => {
    load()
    if (!refreshMs) return undefined
    const id = setInterval(load, refreshMs)
    return () => clearInterval(id)
  }, [load, refreshMs])

  return { ...state, reload: load }
}
