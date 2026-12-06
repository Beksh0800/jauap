// Кабинет соискателя: мои отклики и ответы работодателей.
import { Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, date, plain } from '../api'
import { Empty, ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'

const STATUS = { sent: 'Ждёт ответа', invited: 'Приглашение', declined: 'Отказ' }

export default function MyApplications() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/applications/mine').then(setItems).catch(e => setError(e.message))
  }, [])

  const answered = items?.filter(a => a.status !== 'sent').length ?? 0

  return (
    <>
      <Masthead
        title="Мои отклики"
        lead={items && (items.length === 0
          ? 'Здесь появятся ваши отклики и ответы работодателей.'
          : `Отправлено ${items.length}, ответили на ${answered}. В «Жауап» работодатель обязан ответить на каждый отклик.`)}
      />
      <div className="page">
        {error && <ErrorNote>{error}</ErrorNote>}
        {!items && !error && <Skeleton />}
        {items?.length === 0 && (
          <Empty icon={Send} title="Вы ещё не откликались">
            <Link to="/" className="btn primary">Найти вакансию</Link>
          </Empty>
        )}
        {items?.length > 0 && (
          <ul className="sheet">
            {items.map(a => (
              <li key={a.id} className="arow">
                <span className={`app-dot ${a.status}`} aria-hidden="true" />
                <div className="vrow-main">
                  <Link to={`/vacancy/${a.vacancy_id}`} className="vrow-title">{plain(a.vacancy_title)}</Link>
                  <span className="muted small">
                    Отправлен {date(a.created_at)}{a.replied_at && `, ответ ${date(a.replied_at)}`}
                  </span>
                  {a.reply && <blockquote className="reply">{a.reply}</blockquote>}
                </div>
                <span className={`status-pill app ${a.status}`}>{STATUS[a.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
