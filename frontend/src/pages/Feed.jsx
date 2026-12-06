// Лента опубликованных вакансий: поиск, фильтры, сортировка, страницы.
// Все параметры хранятся в адресе (?q=&type=&exp=&remote=&salary=&sort=&page=) —
// ссылкой с фильтрами можно поделиться, кнопка «Назад» возвращает прежнюю выдачу.
import { ChevronLeft, ChevronRight, SearchX, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../api'
import { useAuth } from '../auth-context'
import { ErrorNote, Masthead, Skeleton, Empty } from '../components/UI.jsx'
import VacancyRow, { SaveButton } from '../components/VacancyRow.jsx'
import ru from '../i18n/ru'
import { useI18n } from '../i18n-context'

// Значения фильтров — ключи категорий датасета (подписи берутся из словаря)
const EMPLOYMENT = Object.keys(ru.employment)
const EXPERIENCE = Object.keys(ru.experience)

const PER_PAGE = 12

export default function Feed() {
  const { user } = useAuth()
  const { t, tp, cat, lang } = useI18n()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const types = params.getAll('type')
  const exp = params.get('exp') || ''
  const remote = params.get('remote') === '1'
  const salary = params.get('salary') === '1'
  const sort = params.get('sort') || 'new'
  const page = Number(params.get('page') || 1)
  const filtered = Boolean(q || types.length || exp || remote || salary)

  const [text, setText] = useState(q)
  const [result, setResult] = useState({ key: null, data: null })
  const [error, setError] = useState('')
  const key = params.toString()
  // Ответ для прежнего адреса не показываем: пока грузится новый, видна заглушка
  const data = result.key === key ? result.data : null
  const setData = fn => setResult(r => ({ ...r, data: fn(r.data) }))

  useEffect(() => {
    api(`/vacancies?${apiQuery(new URLSearchParams(key))}`)
      .then(d => setResult({ key, data: d }))
      .catch(e => setError(e.message))
  }, [key, lang])  // lang: заголовки демо-вакансий переведены на сервере

  // Любое изменение фильтра возвращает на первую страницу
  const update = (changes, resetPage = true) => {
    const next = new URLSearchParams(params)
    for (const [name, value] of Object.entries(changes)) {
      next.delete(name)
      ;[].concat(value).filter(v => v !== '' && v !== false && v != null)
        .forEach(v => next.append(name, v === true ? '1' : v))
    }
    if (resetPage) next.delete('page')
    setParams(next)
  }
  const toggleType = t => update({ type: types.includes(t) ? types.filter(x => x !== t) : [...types, t] })
  const markSaved = (id, saved) =>
    setData(d => ({ ...d, items: d.items.map(v => (v.id === id ? { ...v, saved } : v)) }))

  return (
    <>
      <Masthead title={t('feed.title')} lead={t('feed.lead')}>
        <form className="search" role="search"
              onSubmit={e => { e.preventDefault(); update({ q: text.trim() }) }}>
          <Search size={22} aria-hidden="true" />
          <input value={text} onChange={e => setText(e.target.value)} type="search"
                 placeholder={t('feed.searchPlaceholder')} aria-label={t('feed.searchLabel')} />
          <button className="btn gold">{t('feed.search')}</button>
        </form>
      </Masthead>

      <div className="page">
        <div className="filters" aria-label={t('feed.filters')}>
          <div className="chips">
            {EMPLOYMENT.map(value => (
              <button key={value} type="button" aria-pressed={types.includes(value)}
                      className="chip" onClick={() => toggleType(value)}>{cat('employment', value)}</button>
            ))}
            <button type="button" className="chip" aria-pressed={remote}
                    onClick={() => update({ remote: !remote })}>{t('common.remote')}</button>
            <button type="button" className="chip" aria-pressed={salary}
                    onClick={() => update({ salary: !salary })}>{t('feed.withSalary')}</button>
            <select className={exp ? 'chip-select on' : 'chip-select'} value={exp}
                    onChange={e => update({ exp: e.target.value })} aria-label={t('feed.experience')}>
              <option value="">{t('feed.anyExperience')}</option>
              {EXPERIENCE.map(value => <option key={value} value={value}>{cat('experience', value)}</option>)}
            </select>
            {filtered && (
              <button type="button" className="link-btn" onClick={() => { setText(''); setParams({ sort }) }}>
                <X size={16} />{t('feed.reset')}
              </button>
            )}
          </div>
          <div className="segmented" role="group" aria-label={t('feed.sort')}>
            {[['new', 'feed.sortNew'], ['trust', 'feed.sortTrust']].map(([value, key]) => (
              <button key={value} type="button" aria-pressed={sort === value}
                      onClick={() => update({ sort: value })}>{t(key)}</button>
            ))}
          </div>
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {!data && !error && <Skeleton rows={6} />}
        {data && data.total === 0 && (
          <Empty icon={SearchX} title={t('feed.nothingTitle')}>
            <p className="muted">{t('feed.nothingText')}</p>
          </Empty>
        )}
        {data && data.total > 0 && <>
          <p className="count">
            {t(filtered ? 'feed.found' : 'feed.inFeed')} <b>{data.total}</b> {tp('feed.vacancies', data.total)}
          </p>
          <ul className="sheet">
            {data.items.map(v => (
              <VacancyRow key={v.id} v={v} actions={user?.role === 'seeker' &&
                <SaveButton vacancyId={v.id} saved={v.saved} onChange={s => markSaved(v.id, s)} />} />
            ))}
          </ul>
          {data.pages > 1 && (
            <nav className="pager" aria-label={t('feed.pages')}>
              <button className="icon-btn" disabled={page <= 1} aria-label={t('feed.prevPage')}
                      onClick={() => update({ page: page - 1 }, false)}><ChevronLeft /></button>
              <span><b>{page}</b> {t('feed.pageOf')} {data.pages}</span>
              <button className="icon-btn" disabled={page >= data.pages} aria-label={t('feed.nextPage')}
                      onClick={() => update({ page: page + 1 }, false)}><ChevronRight /></button>
            </nav>
          )}
        </>}
      </div>
    </>
  )
}

// Параметры адреса страницы → параметры API (?type= → employment_type=, ?exp= → experience=)
function apiQuery(params) {
  const query = new URLSearchParams({ sort: params.get('sort') || 'new', page: params.get('page') || 1, per_page: PER_PAGE })
  if (params.get('q')) query.set('q', params.get('q'))
  params.getAll('type').forEach(t => query.append('employment_type', t))
  if (params.get('exp')) query.set('experience', params.get('exp'))
  if (params.get('remote') === '1') query.set('remote', '1')
  if (params.get('salary') === '1') query.set('salary', '1')
  return query
}
