// Лента опубликованных вакансий с поиском, сортировкой и страницами.
// (Карточка вакансии и кабинеты соискателя/работодателя — следующий этап.)
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, place, plain } from '../api'
import { LevelBadge } from '../components/Trust.jsx'

export default function Feed() {
  // Параметры поиска хранятся в адресе (?q=&sort=&page=) — ссылкой можно поделиться
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const sort = params.get('sort') || 'new'
  const page = Number(params.get('page') || 1)

  const [text, setText] = useState(q)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const query = new URLSearchParams({ q, sort, page, per_page: 10 })
    api(`/vacancies?${query}`).then(setData).catch(e => setError(e.message))
  }, [q, sort, page])

  const update = changes => setParams({ q, sort, page, ...changes })

  return (
    <>
      <section className="hero small">
        <h1>Только живые вакансии</h1>
        <p className="lead">Каждую вакансию проверяет модель, подозрительные — ещё и модератор.</p>
      </section>

      <form className="row wrap search" onSubmit={e => { e.preventDefault(); update({ q: text, page: 1 }) }}>
        <input value={text} onChange={e => setText(e.target.value)} type="search"
               placeholder="Должность, город или компания" aria-label="Поиск" />
        <button className="btn primary">Найти</button>
        <select value={sort} onChange={e => update({ sort: e.target.value, page: 1 })}
                aria-label="Сортировка">
          <option value="new">Сначала новые</option>
          <option value="trust">Сначала самые надёжные</option>
        </select>
      </form>

      {error && <p className="error">{error}</p>}
      {data && <>
        <p className="muted">Найдено: {data.total}</p>
        <ul className="feed">
          {data.items.map(v => (
            <li key={v.id} className="item">
              <div className="item-head">
                <Link to={`/vacancy/${v.id}`} className="item-title">{plain(v.title)}</Link>
                <LevelBadge level={v.level} />
              </div>
              <p className="muted small">
                {[v.company, place(v.location), v.employment_type,
                  v.telecommuting && 'удалённо'].filter(Boolean).join(', ')}
              </p>
            </li>
          ))}
        </ul>
        {data.pages > 1 && (
          <nav className="row pager" aria-label="Страницы">
            <button className="btn ghost" disabled={page <= 1}
                    onClick={() => update({ page: page - 1 })}>Назад</button>
            <span>{page} из {data.pages}</span>
            <button className="btn ghost" disabled={page >= data.pages}
                    onClick={() => update({ page: page + 1 })}>Дальше</button>
          </nav>
        )}
      </>}
    </>
  )
}
