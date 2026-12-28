import { useEffect, useMemo, useRef, useState } from 'react'
import { BellIcon } from '@heroicons/react/24/outline'
import { apiRequest } from './appShared'
import { useT } from './appContexts'

const hasTruck = (driver) => driver.assigned_truck_id !== null && driver.assigned_truck_id !== undefined

// Assigns a driver to a truck (or clears it with truckId = null), keeping one driver per truck
// and syncing truck status. A truck's previous driver is unassigned first.
export async function assignDriverToTruckApi({ token, drivers, driverId, truckId }) {
  const driver = drivers.find((d) => Number(d.id) === Number(driverId))
  const previousTruckId = driver && hasTruck(driver) ? Number(driver.assigned_truck_id) : null
  const nextTruckId = truckId === null || truckId === '' || truckId === undefined ? null : Number(truckId)

  if (nextTruckId !== null) {
    const occupants = drivers.filter((d) => Number(d.id) !== Number(driverId) && hasTruck(d) && Number(d.assigned_truck_id) === nextTruckId)
    for (const other of occupants) {
      await apiRequest(`/drivers/${other.id}`, { method: 'PATCH', token, body: { assigned_truck_id: null } })
    }
  }

  await apiRequest(`/drivers/${driverId}`, { method: 'PATCH', token, body: { assigned_truck_id: nextTruckId } })

  if (nextTruckId !== null) {
    await apiRequest(`/trucks/${nextTruckId}`, { method: 'PATCH', token, body: { status: 'on_trip' } })
  }
  if (previousTruckId !== null && previousTruckId !== nextTruckId) {
    const stillOccupied = drivers.some((d) => Number(d.id) !== Number(driverId) && hasTruck(d) && Number(d.assigned_truck_id) === previousTruckId)
    if (!stillOccupied) {
      await apiRequest(`/trucks/${previousTruckId}`, { method: 'PATCH', token, body: { status: 'available' } })
    }
  }
}

export function AssignmentNotifications({ token, trucks, drivers, fetchResources }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [busyKey, setBusyKey] = useState(null)
  const [message, setMessage] = useState('')
  const rootRef = useRef(null)

  const { unassignedDrivers, assignedDrivers, unassignedTrucks, assignedTrucks, truckById, driverByTruckId } = useMemo(() => {
    const truckMap = new Map(trucks.map((truck) => [Number(truck.id), truck]))
    const byTruck = new Map()
    drivers.forEach((driver) => {
      if (hasTruck(driver) && !byTruck.has(Number(driver.assigned_truck_id))) byTruck.set(Number(driver.assigned_truck_id), driver)
    })
    return {
      unassignedDrivers: drivers.filter((d) => !hasTruck(d)),
      assignedDrivers: drivers.filter((d) => hasTruck(d)),
      unassignedTrucks: trucks.filter((truck) => !byTruck.has(Number(truck.id))),
      assignedTrucks: trucks.filter((truck) => byTruck.has(Number(truck.id))),
      truckById: truckMap,
      driverByTruckId: byTruck,
    }
  }, [trucks, drivers])

  async function assign(key, driverId, truckId) {
    if (!truckId) return
    setBusyKey(key)
    setMessage('')
    try {
      await assignDriverToTruckApi({ token, drivers, driverId, truckId })
      await fetchResources()
      setMessage(t('Driver assignment updated.'))
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusyKey(null)
    }
  }

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    const onClick = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [open])

  const alertCount = unassignedDrivers.length + unassignedTrucks.length
  const selectClass = 'rounded-md border border-border bg-dark/40 px-2 py-1 text-xs text-ink outline-none focus:border-accent disabled:opacity-45'
  const sectionTitle = 'mb-1.5 font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted'

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        className="relative grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink transition hover:border-accent"
        aria-label={t('Notifications')}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <BellIcon className="h-[18px] w-[18px]" aria-hidden="true" />
        {alertCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid min-w-[18px] place-items-center rounded-full bg-[#FF4B2B] px-1 text-[10px] font-bold leading-[18px] text-white">{alertCount}</span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-50 max-h-[calc(100svh-5rem)] overflow-y-auto overscroll-contain rounded-xl border border-border bg-[#121826] p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:max-h-[70vh] sm:w-[360px]">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-head text-sm font-semibold text-ink">{t('Assignments')}</p>
            <button type="button" className="text-xs text-muted hover:text-ink" onClick={() => setOpen(false)}>{t('Close')}</button>
          </div>
          {message && <p className="mb-3 text-xs text-green">{message}</p>}

          <p className={sectionTitle}>{t('Drivers without a truck')} ({unassignedDrivers.length})</p>
          <ul className="mb-4 space-y-2">
            {unassignedDrivers.length === 0 && <li className="text-xs text-muted">{t('All drivers have trucks.')}</li>}
            {unassignedDrivers.map((driver) => (
              <li key={driver.id} className="flex items-center justify-between gap-2 rounded-md border border-red-500/30 bg-red-500/5 px-2 py-1.5">
                <span className="truncate text-xs text-ink">{driver.full_name}</span>
                <select
                  className={selectClass}
                  value=""
                  disabled={busyKey === `d${driver.id}` || unassignedTrucks.length === 0}
                  onChange={(e) => assign(`d${driver.id}`, driver.id, e.target.value)}
                >
                  <option value="">{unassignedTrucks.length === 0 ? t('No free trucks') : t('Assign truck…')}</option>
                  {unassignedTrucks.map((truck) => <option key={truck.id} value={truck.id}>{truck.license_plate}</option>)}
                </select>
              </li>
            ))}
          </ul>

          <p className={sectionTitle}>{t('Trucks without a driver')} ({unassignedTrucks.length})</p>
          <ul className="mb-4 space-y-2">
            {unassignedTrucks.length === 0 && <li className="text-xs text-muted">{t('All trucks have drivers.')}</li>}
            {unassignedTrucks.map((truck) => (
              <li key={truck.id} className="flex items-center justify-between gap-2 rounded-md border border-red-500/30 bg-red-500/5 px-2 py-1.5">
                <span className="truncate text-xs text-ink">{truck.license_plate}</span>
                <select
                  className={selectClass}
                  value=""
                  disabled={busyKey === `t${truck.id}` || unassignedDrivers.length === 0}
                  onChange={(e) => assign(`t${truck.id}`, e.target.value, truck.id)}
                >
                  <option value="">{unassignedDrivers.length === 0 ? t('No free drivers') : t('Assign driver…')}</option>
                  {unassignedDrivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.full_name}</option>)}
                </select>
              </li>
            ))}
          </ul>

          <p className={sectionTitle}>{t('Assigned drivers')} ({assignedDrivers.length})</p>
          <ul className="mb-4 space-y-1">
            {assignedDrivers.map((driver) => (
              <li key={driver.id} className="flex justify-between gap-2 text-xs text-body">
                <span className="truncate">{driver.full_name}</span>
                <span className="shrink-0 text-green">{truckById.get(Number(driver.assigned_truck_id))?.license_plate ?? driver.assigned_truck_label}</span>
              </li>
            ))}
          </ul>

          <p className={sectionTitle}>{t('Trucks with drivers')} ({assignedTrucks.length})</p>
          <ul className="space-y-1">
            {assignedTrucks.map((truck) => (
              <li key={truck.id} className="flex justify-between gap-2 text-xs text-body">
                <span className="truncate">{truck.license_plate}</span>
                <span className="shrink-0 text-green">{driverByTruckId.get(Number(truck.id))?.full_name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
