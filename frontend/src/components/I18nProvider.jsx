import { useCallback, useMemo, useState } from 'react'
import { setApiLanguage } from '../api'
import { formatters, initialLang, translate, translatePlural } from '../i18n'
import { I18nContext } from '../i18n-context'

export default function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const value = initialLang()
    setApiLanguage(value)
    document.documentElement.lang = value
    return value
  })

  const setLang = useCallback(value => {
    localStorage.setItem('jauap.lang', value)
    setApiLanguage(value)                // следующие запросы — с Accept-Language нового языка
    document.documentElement.lang = value  // для экранных читалок и переносов
    setLangState(value)
  }, [])

  const value = useMemo(() => ({
    lang,
    setLang,
    t: (key, params) => translate(lang, key, params),
    tp: (key, n, params) => translatePlural(lang, key, n, params),
    // Подпись значения категории датасета: cat('employment', 'Full-time') → «Полный день»
    cat: (group, raw) => (raw ? translate(lang, `${group}.${raw}`) : ''),
    fmt: formatters(lang),
  }), [lang, setLang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
