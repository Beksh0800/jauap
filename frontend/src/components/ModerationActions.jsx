// Кнопки модератора «Одобрить / Отклонить». Используются в очереди и на странице вакансии.
import { useState } from 'react'
import { api } from '../api'

// Частые причины отказа — заполняются одним нажатием
const QUICK_REASONS = [
  'Просят оплату или личные данные',
  'Нет сведений о компании',
  'Нереальная зарплата за простую работу',
  'Дубликат вакансии',
]

export default function ModerationActions({ vacancyId, canApprove = true, onDone }) {
  const [rejecting, setRejecting] = useState(false)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const decide = async decision => {
    setBusy(true)
    setError('')
    try {
      const updated = await api(`/moderation/${vacancyId}`, {
        method: 'PATCH', body: { decision, comment },
      })
      onDone(updated)
    } catch (e) {
      setError(e.fields?.comment || e.message)
      setBusy(false)
    }
  }

  return (
    <div className="actions">
      {rejecting ? (
        <div className="stack">
          <div className="row wrap">
            {QUICK_REASONS.map(r => (
              <button key={r} type="button" className="chip" onClick={() => setComment(r)}>{r}</button>
            ))}
          </div>
          <textarea value={comment} onChange={e => setComment(e.target.value)} rows={2}
                    placeholder="Причина отказа — её увидит работодатель" maxLength={500}
                    aria-label="Причина отказа" />
          <div className="row">
            <button className="btn danger" disabled={busy} onClick={() => decide('rejected')}>
              Отклонить
            </button>
            <button className="btn ghost" onClick={() => setRejecting(false)}>Отмена</button>
          </div>
        </div>
      ) : (
        <div className="row wrap">
          {canApprove && (
            <button className="btn primary" disabled={busy} onClick={() => decide('approved')}>
              Одобрить
            </button>
          )}
          <button className="btn ghost danger" onClick={() => setRejecting(true)}>
            {canApprove ? 'Отклонить…' : 'Снять с публикации…'}
          </button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
