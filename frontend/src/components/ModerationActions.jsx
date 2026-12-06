// Кнопки модератора «Одобрить / Отклонить». Используются в очереди и на странице вакансии.
import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { api } from '../api'
import { useI18n } from '../i18n-context'
import { useToast } from '../toast-context'


export default function ModerationActions({ vacancyId, canApprove = true, onDone, approveText, rejectText }) {
  const toast = useToast()
  const { t } = useI18n()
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
      toast(t(decision === 'approved' ? 'moderation.approved' : 'moderation.rejected'))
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
            {/* Частые причины отказа — заполняются одним нажатием */}
            {t('moderation.quick').map(r => (
              <button key={r} type="button" className="chip" aria-pressed={comment === r}
                      onClick={() => setComment(r)}>{r}</button>
            ))}
          </div>
          <textarea value={comment} onChange={e => setComment(e.target.value)} rows={2}
                    placeholder={t('moderation.rejectPlaceholder')} maxLength={500}
                    aria-label={t('moderation.rejectLabel')} />
          <div className="row">
            <button className="btn danger" disabled={busy || !comment.trim()} onClick={() => decide('rejected')}>
              <X size={18} />{t('moderation.reject')}
            </button>
            <button className="btn ghost" onClick={() => setRejecting(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      ) : (
        <div className="row wrap">
          {canApprove && (
            <button className="btn approve" disabled={busy} onClick={() => decide('approved')}>
              <Check size={18} />{approveText || t('moderation.approve')}
            </button>
          )}
          <button className="btn ghost danger" onClick={() => setRejecting(true)}>
            {rejectText || t(canApprove ? 'moderation.rejectMore' : 'moderation.takeDown')}
          </button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
