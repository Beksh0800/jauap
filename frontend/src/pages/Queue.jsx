// Очередь модерации. Модель уже отсортировала вакансии: самые подозрительные сверху,
// разбиты на группы «Похожа на фейк» и «Нужна проверка».
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, date, place, plain } from '../api'
import ModerationActions from '../components/ModerationActions.jsx'
import { LevelBadge, ProbBar } from '../components/Trust.jsx'

const TABS = [
  ['review', 'На проверке'],
  ['rejected', 'Отклонённые'],
  ['approved', 'Одобренные'],
]
const GROUPS = [
  ['fake', 'Похожа на фейк'],
  ['review', 'Нужна проверка'],
]

export default function Queue() {
  const [status, setStatus] = useState('review')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/moderation?status=${status}`).then(setItems).catch(e => setError(e.message))
  }, [status])

  // После решения убираем вакансию из списка без перезагрузки страницы
  const remove = id => setItems(list => list.filter(v => v.id !== id))

  return (
    <>
      <div className="tabs" role="tablist">
        {TABS.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={status === key}
                  className={status === key ? 'active' : ''}
                  onClick={() => { setItems(null); setStatus(key) }}>
            {label}
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="muted">Загрузка…</p>}
      {items?.length === 0 && <p className="pad">Здесь пусто.</p>}

      {items && status === 'review'
        ? GROUPS.map(([code, title]) => {
            const group = items.filter(v => v.level.code === code)
            return group.length > 0 && (
              <section key={code} className="group">
                <h2>{title} <span className="muted">{group.length}</span></h2>
                {group.map(v => <Item key={v.id} v={v} onDone={() => remove(v.id)} />)}
              </section>
            )
          })
        : items?.map(v => <Item key={v.id} v={v} />)}
    </>
  )
}

function Item({ v, onDone }) {
  return (
    <article className="item">
      <div className="item-head">
        <Link to={`/vacancy/${v.id}`} className="item-title">{plain(v.title)}</Link>
        <LevelBadge level={v.level} prob={v.fake_prob} />
      </div>
      <ProbBar prob={v.fake_prob} code={v.level.code} />
      <p className="muted small">
        {[v.company, place(v.location), v.employment_type].filter(Boolean).join(', ')}
        {', '}добавлена {date(v.created_at)}
      </p>
      {onDone && <ModerationActions vacancyId={v.id} onDone={onDone} />}
    </article>
  )
}
