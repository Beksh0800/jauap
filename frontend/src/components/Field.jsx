// Поле формы с подписью и ошибкой от сервера (ответ 422: { fields: { title: '…' } })
export default function Field({ label, error, hint, children }) {
  return (
    <label className={error ? 'field has-error' : 'field'}>
      <span>{label}</span>
      {children}
      {hint && !error && <small className="muted">{hint}</small>}
      {error && <small className="error" role="alert">{error}</small>}
    </label>
  )
}
