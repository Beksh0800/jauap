import { Briefcase, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { HOME_BY_ROLE, useAuth } from '../auth-context'
import AuthLayout from '../components/AuthLayout.jsx'
import Field from '../components/Field.jsx'
import { ErrorNote } from '../components/UI.jsx'

// Демо-аккаунты из команды seed — для быстрого показа на защите
const DEMO = [
  ['seeker@jauap.kz', 'Соискатель', UserRound],
  ['employer@jauap.kz', 'Работодатель', Briefcase],
  ['moderator@jauap.kz', 'Модератор', ShieldCheck],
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
    <AuthLayout>
      <h1>Вход</h1>
      <form onSubmit={submit} className="stack">
        <Field label="E-mail">
          <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                 autoComplete="email" required />
        </Field>
        <Field label="Пароль">
          <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                 autoComplete="current-password" required />
        </Field>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button className="btn primary big wide" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
        <p className="muted small">Нет аккаунта? <Link to="/register">Зарегистрироваться</Link></p>
      </form>

      <div className="demo">
        <p className="muted small">Демо-доступ для защиты, пароль demo12345</p>
        <div className="demo-roles">
          {DEMO.map(([demoEmail, label, Icon]) => (
            <button key={demoEmail} className="role-card" disabled={busy}
                    onClick={() => submit(null, { email: demoEmail, password: 'demo12345' })}>
              <Icon size={22} />{label}
            </button>
          ))}
        </div>
      </div>
    </AuthLayout>
  )
}
