import { AtondaMark } from './atondaBrand'
import {
  ArrowRightOnRectangleIcon, BellAlertIcon, ClockIcon, DocumentChartBarIcon,
  EllipsisHorizontalCircleIcon, LinkIcon, MapIcon, MapPinIcon, QuestionMarkCircleIcon,
  ShieldCheckIcon, Squares2X2Icon, TruckIcon, UsersIcon, VideoCameraIcon, WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline'

export function LogoIcon({ className = 'h-8 w-8 text-[#FF4B2B]' }) {
  return <AtondaMark className={className} />
}

export function RailChevronIcon({ collapsed }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M8 4v16" />
      <polyline points={collapsed ? '13 9 16 12 13 15' : '16 9 13 12 16 15'} />
    </svg>
  )
}

export function PlannerPanelIcon({ open }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M10 4v16" />
      <path d={open ? 'm13 9 3 3-3 3' : 'm16 9-3 3 3 3'} />
    </svg>
  )
}

export function PlannerThemeIcon({ light }) {
  return light ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
  ) : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M20 15.4A8.5 8.5 0 0 1 8.6 4 8.5 8.5 0 1 0 20 15.4Z" /></svg>
}

export function RailItemIcon({ itemKey }) {
  const icons = {
    'fleet-view': MapIcon,
    'fleet-manager': Squares2X2Icon,
    drivers: UsersIcon,
    vehicles: TruckIcon,
    integrations: LinkIcon,
    hos: ClockIcon,
    diagnostics: WrenchScrewdriverIcon,
    ifta: DocumentChartBarIcon,
    history: ClockIcon,
    safety: ShieldCheckIcon,
    alerts: BellAlertIcon,
    cameras: VideoCameraIcon,
    routes: MapPinIcon,
    support: QuestionMarkCircleIcon,
    logout: ArrowRightOnRectangleIcon,
    more: EllipsisHorizontalCircleIcon,
  }
  const Icon = icons[itemKey] ?? QuestionMarkCircleIcon
  return <Icon width={18} height={18} strokeWidth={1.7} aria-hidden="true" />
}

export function GpsIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" />
      <line x1="12" y1="2" x2="12" y2="5" /><line x1="12" y1="19" x2="12" y2="22" />
      <line x1="2" y1="12" x2="5" y2="12" /><line x1="19" y1="12" x2="22" y2="12" />
    </svg>
  )
}

export function EldIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

export function DvirIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="2" width="14" height="20" rx="2" /><line x1="9" y1="7" x2="15" y2="7" />
      <line x1="9" y1="11" x2="15" y2="11" /><line x1="9" y1="15" x2="13" y2="15" />
    </svg>
  )
}

export function IftaIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" /><line x1="8" y1="21" x2="16" y2="21" />
      <line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  )
}

export function WeatherSunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
    </svg>
  )
}

export function WeatherRainIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 18a4 4 0 1 1 .9-7.9A5 5 0 1 1 18 12h-1" />
      <path d="m8 18 1 2m4-2 1 2m4-2 1 2" />
    </svg>
  )
}

export function WeatherCloudIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 18a4 4 0 1 1 .9-7.9A5 5 0 1 1 18 12h-1" />
    </svg>
  )
}

export function ThermometerIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0Z" />
    </svg>
  )
}

export function DropletIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3s6 6.4 6 10a6 6 0 0 1-12 0c0-3.6 6-10 6-10Z" />
    </svg>
  )
}

export function RainDropIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4c3 3.4 4.8 5.9 4.8 8.3a4.8 4.8 0 1 1-9.6 0C7.2 9.9 9 7.4 12 4Z" />
      <path d="M9.5 13.3c.5 1 1.5 1.7 2.7 1.9" />
    </svg>
  )
}

export function CloudsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.5 18A3.5 3.5 0 1 1 7 11.1 4.5 4.5 0 0 1 16.2 12H17a3 3 0 1 1 0 6Z" />
    </svg>
  )
}
