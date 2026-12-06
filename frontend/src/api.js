// Все запросы к серверу проходят через эту функцию.
// Она добавляет заголовки, превращает JSON в объект и единообразно обрабатывает ошибки.

export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message)
    this.status = status
    this.fields = fields // ошибки по полям формы: { email: 'Некорректный e-mail' }
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const options = { method, credentials: 'same-origin', headers: {} }
  if (body !== undefined) {
    // Сервер принимает изменения только в JSON — это часть защиты от CSRF
    options.headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(`/api${path}`, options)
  } catch {
    throw new ApiError(0, 'Сервер недоступен. Проверьте, что запущен backend (python run.py).')
  }

  if (response.status === 204) return null
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new ApiError(response.status, data.error || 'Ошибка запроса', data.fields)
  }
  return data
}

// В датасете встречаются HTML-сущности (&amp;). Превращаем их в обычный текст.
// DOMParser не выполняет скрипты и ничего не вставляет на страницу — это безопасно.
export function plain(text) {
  if (!text || !text.includes('&')) return text || ''
  return new DOMParser().parseFromString(text, 'text/html').documentElement.textContent
}

export const pct = (x, digits = 0) =>
  x === null || x === undefined ? '—' : `${(x * 100).toFixed(digits).replace('.', ',')} %`

// Вероятность для показа: 0.999 не округляем до «100 %», ведь модель не бывает уверена на 100
export const prob = x => {
  if (x > 0.99 && x < 1) return pct(Math.min(x, 0.999), 1)
  if (x < 0.01) return 'меньше 1 %'
  return pct(x)
}

// «US, CA, , Bakersfield» → «US, CA, Bakersfield»
export const place = loc => plain(loc).split(',').map(s => s.trim()).filter(Boolean).join(', ')

export const date = iso => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '')

// Индекс доверия: чем выше, тем меньше похоже на фейк (100 − вероятность фейка в %).
// Это главная цифра для людей; вероятность фейка остаётся в аналитике модератора.
// Крайние 0 и 100 не показываем: модель никогда не уверена полностью.
export const trust = p => Math.max(1, Math.min(99, Math.round((1 - p) * 100)))

// «сегодня», «вчера», «5 дн. назад», дальше — дата
export function ago(iso) {
  if (!iso) return ''
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return 'сегодня'
  if (days === 1) return 'вчера'
  if (days < 30) return `${days} дн. назад`
  return date(iso)
}

// Склонение: plural(5, 'жалоба', 'жалобы', 'жалоб') → 'жалоб'
export function plural(n, one, few, many) {
  const mod10 = n % 10, mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}
