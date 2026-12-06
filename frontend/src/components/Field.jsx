// Поле формы с подписью и ошибкой от сервера (ответ 422: { fields: { title: '…' } })
import { useI18n } from '../i18n-context'

export default function Field({ label, error, hint, required = false, children }) {
  const { t } = useI18n()
  return (
    <label className={error ? 'field has-error' : 'field'}>
      <span className="field-label">{label}{required && <span className="req" aria-label={t('common.required')}> *</span>}</span>
      {children}
      {hint && !error && <small className="hint">{hint}</small>}
      {error && <small className="field-error" role="alert">{error}</small>}
    </label>
  )
}
