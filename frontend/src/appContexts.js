import { createContext, useCallback, useContext } from 'react'
import { LOCALES, translate } from './i18n'

export const LanguageContext = createContext({ language: 'en', setLanguage: () => {} })
export const AccountProfileContext = createContext({ profile: null, status: 'idle', error: '' })

export function useT() {
  const { language } = useContext(LanguageContext)
  return useCallback((text, vars) => translate(language, text, vars), [language])
}

export function useLocale() {
  const { language } = useContext(LanguageContext)
  return LOCALES[language] ?? LOCALES.en
}
