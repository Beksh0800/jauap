// Очередь модерации. Модель уже отсортировала вакансии: самые подозрительные сверху,
// разбиты на группы «Похожа на фейк» и «Нужна проверка».
import { useEffect, useState } from 'react'
import { api, pct, plain } from '../api'
import { LevelBadge, ProbBar, Reasons } from '../components/Trust.jsx'

const TABS = [
  ['review', 'На проверке'],
  ['rejected', 'Отклонённые'],
  ['approved', 'Одобренные'],
]
const GROUPS = [
  ['fake', 'Похожа на фейк'],
  ['review', 'Нужна проверка'],
]
// Частые причины отказа — заполняются одним нажатием
const QUICK_REASONS = [
  'Просят оплату или личные данные',
  'Нет сведений о компании',
  'Нереальная зарплата за простую работу',
  'Дубликат вакансии',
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
                {group.map(v => <Item key={v.id} v={v} onDone={remove} />)}
              </section>
            )
          })
        : items?.map(v => <Item key={v.id} v={v} readOnly />)}
    </>
  )
}

function Item({ v, onDone, readOnly }) {
  const [details, setDetails] = useState(null)
  const [open, setOpen] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const toggle = async () => {
    setOpen(!open)
    if (!details) {
      try {
        setDetails(await api(`/vacancies/${v.id}`))  // текст и объяснение загружаем по запросу
      } catch (e) {
        setError(e.message)
      }
    }
  }

  const decide = async decision => {
    setBusy(true)
    setError('')
    try {
      await api(`/moderation/${v.id}`, { method: 'PATCH', body: { decision, comment } })
      onDone(v.id)
    } catch (e) {
      setError(e.fields?.comment || e.message)
      setBusy(false)
    }
  }

  return (
    <article className="item">
      <div className="item-head">
        <button className="title-btn" onClick={toggle} aria-expanded={open}>
          {plain(v.title)}
        </button>
        <LevelBadge level={v.level} prob={v.fake_prob} />
      </div>
      <ProbBar prob={v.fake_prob} code={v.level.code} />
      <p className="muted small">
        {[v.company, plain(v.location), v.employment_type].filter(Boolean).join(', ')}
        {', '}добавлена {new Date(v.created_at).toLocaleDateString('ru-RU')}
      </p>

      {open && (
        <div className="details">
          {!details && !error && <p className="muted">Загрузка…</p>}
          {details && <>
            <h3>Почему модель так решила</h3>
            <Reasons reasons={details.reasons} />
            {details.moderator_comment && (
              <p><b>Комментарий модератора:</b> {details.moderator_comment}</p>
            )}
            <h3>Описание</h3>
            <p className="desc">{plain(details.description)}</p>
          </>}
        </div>
      )}

      {!readOnly && (
        <div className="actions">
          {rejecting ? (
            <div className="stack">
              <div className="row wrap">
                {QUICK_REASONS.map(r => (
                  <button key={r} className="chip" onClick={() => setComment(r)}>{r}</button>
                ))}
              </div>
              <textarea value={comment} onChange={e => setComment(e.target.value)} rows={2}
                        placeholder="Причина отказа — её увидит работодатель" maxLength={500} />
              <div className="row">
                <button className="btn danger" disabled={busy} onClick={() => decide('rejected')}>
                  Отклонить
                </button>
                <button className="btn ghost" onClick={() => setRejecting(false)}>Отмена</button>
              </div>
            </div>
          ) : (
            <div className="row">
              <button className="btn primary" disabled={busy} onClick={() => decide('approved')}>
                Одобрить
              </button>
              <button className="btn ghost danger" onClick={() => setRejecting(true)}>
                Отклонить…
              </button>
              <span className="muted small">
                Модель: {pct(v.fake_prob)} за фейк
              </span>
            </div>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      )}
    </article>
  )
}
