// Поле формы с подписью и ошибкой от сервера (ответ 422: { fields: { title: '…' } })
export default function Field({ label, error, hint, required = false, children }) {
  return (
    <label className={error ? 'field has-error' : 'field'}>
      <span className="field-label">{label}{required && <span className="req" aria-label="обязательное поле"> *</span>}</span>
      {children}
      {hint && !error && <small className="hint">{hint}</small>}
      {error && <small className="field-error" role="alert">{error}</small>}
    </label>
  )
}
