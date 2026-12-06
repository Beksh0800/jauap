// Переводы без внешних библиотек: словари ru/kk, подстановки {name} и формы для чисел.
// Здесь только чистые функции — их используют и компоненты (через useI18n), и api.js.
import kk from './kk'
import ru from './ru'

export const LANGS = ['ru', 'kk']
export const DEFAULT_LANG = 'ru'
const DICTS = { ru, kk }
const LOCALES = { ru: 'ru-RU', kk: 'kk-KZ' }

function lookup(lang, key) {
  const find = dict => key.split('.').reduce((node, part) => node?.[part], dict)
  return find(DICTS[lang]) ?? find(DICTS[DEFAULT_LANG])
}

const fill = (text, params) =>
  text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? params[name] : match))

// t('feed.title'), t('myVacancies.summary', { total: 5, live: 3 }); массивы возвращаются как есть
export function translate(lang, key, params = {}) {
  const value = lookup(lang, key)
  if (value === undefined) return key
  return typeof value === 'string' ? fill(value, params) : value
}

// tp('feed.vacancies', 5) → «вакансий»; правило выбора формы — Intl.PluralRules языка
export function translatePlural(lang, key, n, params = {}) {
  const forms = lookup(lang, key)
  if (!forms) return key
  const category = new Intl.PluralRules(LOCALES[lang]).select(n)
  return fill(forms[category] ?? forms.other ?? forms.many, { n, ...params })
}

export function formatters(lang) {
  const t = (key, params) => translate(lang, key, params)
  const pct = (x, digits = 0) =>
    x === null || x === undefined ? '—' : `${(x * 100).toFixed(digits).replace('.', ',')} %`
  // ДД.ММ.ГГГГ одинаково принято в обоих языках. Собираем вручную: для kk-KZ браузеры
  // с разными данными ICU выдают то 18.11.2026, то 2026-11-18.
  const date = iso => {
    if (!iso) return ''
    const d = new Date(iso)
    const two = n => String(n).padStart(2, '0')
    return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`
  }
  return {
    pct,
    date,
    // Вероятность для показа: 0.999 не округляем до «100 %», ведь модель не бывает уверена на 100
    prob: x => {
      if (x > 0.99 && x < 1) return pct(Math.min(x, 0.999), 1)
      if (x < 0.01) return t('trust.lessThan1')
      return pct(x)
    },
    // «сегодня», «вчера», «5 дней назад», дальше — дата
    ago: iso => {
      if (!iso) return ''
      const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
      if (days <= 0) return t('time.today')
      if (days === 1) return t('time.yesterday')
      if (days < 30) return translatePlural(lang, 'time.daysAgo', days)
      return date(iso)
    },
  }
}

export function initialLang() {
  const saved = localStorage.getItem('jauap.lang')
  if (LANGS.includes(saved)) return saved
  return navigator.language?.toLowerCase().startsWith('kk') ? 'kk' : DEFAULT_LANG
}
