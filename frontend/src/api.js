// Все запросы к серверу проходят через эту функцию.
// Она добавляет заголовки, превращает JSON в объект и единообразно обрабатывает ошибки.
import { DEFAULT_LANG, translate } from './i18n'

export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message)
    this.status = status
    this.fields = fields // ошибки по полям формы: { email: 'Некорректный e-mail' }
  }
}

// Язык интерфейса: сервер отвечает на нём (ошибки, объяснения модели, причины жалоб)
let language = DEFAULT_LANG
export const setApiLanguage = lang => { language = lang }

export async function api(path, { method = 'GET', body } = {}) {
  const options = { method, credentials: 'same-origin', headers: { 'Accept-Language': language } }
  if (body !== undefined) {
    // Сервер принимает изменения только в JSON — это часть защиты от CSRF
    options.headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(`/api${path}`, options)
  } catch {
    throw new ApiError(0, translate(language, 'common.serverDown'))
  }

  if (response.status === 204) return null
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new ApiError(response.status, data.error || translate(language, 'common.requestFailed'), data.fields)
  }
  return data
}

// В датасете встречаются HTML-сущности (&amp;). Превращаем их в обычный текст.
// DOMParser не выполняет скрипты и ничего не вставляет на страницу — это безопасно.
// Текст вакансии для показа: перевод на язык интерфейса (есть у демо-вакансий), иначе оригинал
export const shown = (v, field) => v.tr?.[field] || v[field]

export function plain(text) {
  if (!text || !text.includes('&')) return text || ''
  return new DOMParser().parseFromString(text, 'text/html').documentElement.textContent
}

// «US, CA, , Bakersfield» → «US, CA, Bakersfield»
export const place = loc => plain(loc).split(',').map(s => s.trim()).filter(Boolean).join(', ')

// Индекс доверия: чем выше, тем меньше похоже на фейк (100 − вероятность фейка в %).
// Это главная цифра для людей; вероятность фейка остаётся в аналитике модератора.
// Крайние 0 и 100 не показываем: модель никогда не уверена полностью.
export const trust = p => Math.max(1, Math.min(99, Math.round((1 - p) * 100)))
