import { useCallback, useEffect, useState } from 'react'

const THEME_STORAGE_KEY = 'truckAppTheme'
const THEME_EVENT = 'truck-app-theme'

function readTheme() {
  return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark'
}

export function useAppTheme() {
  const [theme, setThemeState] = useState(readTheme)

  useEffect(() => {
    const sync = () => setThemeState(readTheme())
    window.addEventListener(THEME_EVENT, sync)
    return () => window.removeEventListener(THEME_EVENT, sync)
  }, [])

  const setTheme = useCallback((next) => {
    localStorage.setItem(THEME_STORAGE_KEY, next)
    window.dispatchEvent(new Event(THEME_EVENT))
  }, [])

  return [theme, setTheme]
}
