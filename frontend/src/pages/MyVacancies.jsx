// Кабинет работодателя: мои вакансии, их статус после проверки и отклики без ответа.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, date, plain } from '../api'
import { LevelBadge } from '../components/Trust.jsx'

const STATUS = {
  published: 'Опубликована',
  approved: 'Опубликована после проверки',
  review: 'На проверке у модератора',
  rejected: 'Отклонена модератором',
}

export default function MyVacancies() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/vacancies/mine').then(setItems).catch(e => setError(e.message))
  }, [])

  const remove = async v => {
    if (!window.confirm(`Удалить вакансию «${plain(v.title)}»? Отклики на неё тоже удалятся.`)) return
    try {
      await api(`/vacancies/${v.id}`, { method: 'DELETE' })
      setItems(list => list.filter(x => x.id !== v.id))
    } catch (e) {
      setError(e.message)
    }
  }

  if (error) return <p className="error pad">{error}</p>
  if (!items) return <p className="muted pad">Загрузка…</p>

  const unanswered = items.reduce((sum, v) => sum + v.unanswered, 0)
  const live = items.filter(v => v.status === 'published' || v.status === 'approved').length

  return (
    <>
      <section className="hero small">
        <h1>Мои вакансии</h1>
        <p className="lead">
          {items.length === 0
            ? 'Вы ещё не разместили ни одной вакансии.'
            : `Всего ${items.length}, в ленте ${live}.`}
          {unanswered > 0 && ` Кандидаты ждут ответа: ${unanswered}.`}
        </p>
        <Link to="/employer/new" className="btn primary">Разместить вакансию</Link>
      </section>

      {unanswered > 0 && (
        <p className="warn">
          В «Жауап» на каждый отклик нужно ответить. Если не отвечать больше 7 дней,
          модератор может снять вакансию как «призрачную».
        </p>
      )}

      <ul className="feed">
        {items.map(v => (
          <li key={v.id} className="item">
            <div className="item-head">
              <Link to={`/vacancy/${v.id}`} className="item-title">{plain(v.title)}</Link>
              <LevelBadge level={v.level} prob={v.fake_prob} />
            </div>
            <p className="muted small">
              <span className={`status-text ${v.status}`}>{STATUS[v.status]}</span>, размещена {date(v.created_at)}
            </p>
            <div className="row wrap my-row">
              <span>
                Откликов: {v.applications}
                {v.unanswered > 0 && <b className="need-reply"> без ответа: {v.unanswered}</b>}
              </span>
              <Link to={`/vacancy/${v.id}`} className="btn ghost">
                {v.unanswered > 0 ? 'Ответить кандидатам' : 'Открыть'}
              </Link>
              <button className="btn ghost danger" onClick={() => remove(v)}>Удалить</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
