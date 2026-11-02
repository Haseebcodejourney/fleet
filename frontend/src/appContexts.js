import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { LOCALES, translate } from './i18n'

export const LanguageContext = createContext({ language: 'en', setLanguage: () => {} })
export const AccountProfileContext = createContext({ profile: null, status: 'idle', error: '' })
const THEME_STORAGE_KEY = 'truckAppTheme'
const THEME_EVENT = 'truck-app-theme'

function readTheme() {
  return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark'
}

export function useT() {
  const { language } = useContext(LanguageContext)
  return useCallback((text, vars) => translate(language, text, vars), [language])
}

export function useLocale() {
  const { language } = useContext(LanguageContext)
  return LOCALES[language] ?? LOCALES.en
}

export function useTheme() {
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
