// Общие элементы страниц: фирменная шапка страницы, загрузка, пустое состояние.
import { useI18n } from '../i18n-context'

// Ультрамариновая шапка, которой открывается каждая страница. children — под заголовком
// (поиск, кнопки); aside — справа (например, большой индекс доверия).
export function Masthead({ title, lead, children, aside, top, wide = false }) {
  return (
    <section className={wide ? 'masthead wide' : 'masthead'}>
      <div className="masthead-in">
        <div className="masthead-main">
          {top}
          <h1>{title}</h1>
          {lead && <p className="lead">{lead}</p>}
          {children}
        </div>
        {aside && <div className="masthead-aside">{aside}</div>}
      </div>
    </section>
  )
}

// Заглушка на время загрузки: серые строки вместо «Загрузка…»
export function Skeleton({ rows = 4 }) {
  const { t } = useI18n()
  return (
    <div className="sheet" aria-busy="true" aria-label={t('common.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton-row">
          <span className="sk sk-tile" />
          <span className="sk-lines"><span className="sk sk-line" /><span className="sk sk-line short" /></span>
        </div>
      ))}
    </div>
  )
}

// Пустой список — не тупик: объясняем, что делать дальше
export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      {Icon && <Icon size={36} strokeWidth={1.5} />}
      <p className="empty-title">{title}</p>
      {children}
    </div>
  )
}

export function ErrorNote({ children }) {
  return <p className="error-note" role="alert">{children}</p>
}
