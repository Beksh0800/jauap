// Кабинет соискателя: мои отклики и ответы работодателей.
import { Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, plain } from '../api'
import { Empty, ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'
import { useI18n } from '../i18n-context'

export default function MyApplications() {
  const { t, fmt, lang } = useI18n()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/applications/mine').then(setItems).catch(e => setError(e.message))
  }, [lang])  // lang: переведённые заголовки

  const answered = items?.filter(a => a.status !== 'sent').length ?? 0

  return (
    <>
      <Masthead
        title={t('myApplications.title')}
        lead={items && (items.length === 0
          ? t('myApplications.empty')
          : t('myApplications.summary', { total: items.length, answered }))}
      />
      <div className="page">
        {error && <ErrorNote>{error}</ErrorNote>}
        {!items && !error && <Skeleton />}
        {items?.length === 0 && (
          <Empty icon={Send} title={t('myApplications.emptyTitle')}>
            <Link to="/" className="btn primary">{t('myApplications.find')}</Link>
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
                    {t('myApplications.sent', { date: fmt.date(a.created_at) })}
                    {a.replied_at && t('myApplications.replied', { date: fmt.date(a.replied_at) })}
                  </span>
                  {a.reply && <blockquote className="reply">{a.reply}</blockquote>}
                </div>
                <span className={`status-pill app ${a.status}`}>{t(`myApplications.status.${a.status}`)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
