// Кабинет соискателя: мои отклики и ответы работодателей.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, date, plain } from '../api'

const STATUS = { sent: 'Ждёт ответа', invited: 'Приглашение', declined: 'Отказ' }

export default function MyApplications() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/applications/mine').then(setItems).catch(e => setError(e.message))
  }, [])

  if (error) return <p className="error pad">{error}</p>
  if (!items) return <p className="muted pad">Загрузка…</p>

  const answered = items.filter(a => a.status !== 'sent').length

  return (
    <>
      <section className="hero small">
        <h1>Мои отклики</h1>
        <p className="lead">
          {items.length === 0
            ? 'Вы ещё не откликались на вакансии.'
            : `Отправлено ${items.length}, ответили на ${answered}.`}
        </p>
        {items.length === 0 && <Link to="/" className="btn primary">Найти вакансию</Link>}
      </section>

      <ul className="feed">
        {items.map(a => (
          <li key={a.id} className="item">
            <div className="item-head">
              <Link to={`/vacancy/${a.vacancy_id}`} className="item-title">{plain(a.vacancy_title)}</Link>
              <span className={`app-status ${a.status}`}>{STATUS[a.status]}</span>
            </div>
            <p className="muted small">
              Отправлен {date(a.created_at)}{a.replied_at && `, ответ ${date(a.replied_at)}`}
            </p>
            {a.reply && <p>«{a.reply}»</p>}
          </li>
        ))}
      </ul>
    </>
  )
}
