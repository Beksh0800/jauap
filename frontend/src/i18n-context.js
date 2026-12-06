// Текущий язык и функции перевода для компонентов:
// const { t, tp, fmt, cat, lang, setLang } = useI18n()
import { createContext, useContext } from 'react'

export const I18nContext = createContext(null)

export const useI18n = () => useContext(I18nContext)
