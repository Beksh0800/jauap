import { useState } from 'react'
import { useNavigate } from 'react-router'
import { HOME_BY_ROLE, useAuth } from '../auth-context'

// Демо-аккаунты из команды seed — для быстрого показа на защите
const DEMO = [
  ['moderator@jauap.kz', 'Модератор'],
  ['employer@jauap.kz', 'Работодатель'],
  ['seeker@jauap.kz', 'Соискатель'],
]

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e, creds = { email, password }) => {
    e?.preventDefault()
    setBusy(true)
    setError('')
    try {
      const user = await login(creds.email, creds.password)
      navigate(HOME_BY_ROLE[user.role])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="auth">
      <h1>Вход</h1>
      <form onSubmit={submit} className="stack">
        <label>E-mail
          <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                 autoComplete="email" required />
        </label>
        <label>Пароль
          <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                 autoComplete="current-password" required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
      </form>

      <div className="demo">
        <p className="muted">Демо-доступ, пароль demo12345:</p>
        <div className="row">
          {DEMO.map(([demoEmail, label]) => (
            <button key={demoEmail} className="btn ghost" disabled={busy}
                    onClick={() => submit(null, { email: demoEmail, password: 'demo12345' })}>
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
