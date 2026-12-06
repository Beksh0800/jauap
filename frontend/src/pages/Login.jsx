import { Briefcase, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { HOME_BY_ROLE, useAuth } from '../auth-context'
import AuthLayout from '../components/AuthLayout.jsx'
import Field from '../components/Field.jsx'
import { ErrorNote } from '../components/UI.jsx'
import { useI18n } from '../i18n-context'

// Демо-аккаунты из команды seed — для быстрого показа на защите
const DEMO = [
  ['seeker@jauap.kz', 'seeker', UserRound],
  ['employer@jauap.kz', 'employer', Briefcase],
  ['moderator@jauap.kz', 'moderator', ShieldCheck],
]

export default function Login() {
  const { login } = useAuth()
  const { t } = useI18n()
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
      <h1>{t('auth.loginTitle')}</h1>
      <form onSubmit={submit} className="stack">
        <Field label={t('auth.email')}>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                 autoComplete="email" required />
        </Field>
        <Field label={t('auth.password')}>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                 autoComplete="current-password" required />
        </Field>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button className="btn primary big wide" disabled={busy}>{t(busy ? 'auth.loggingIn' : 'auth.login')}</button>
        <p className="muted small">{t('auth.noAccount')} <Link to="/register">{t('auth.toRegister')}</Link></p>
      </form>

      <div className="demo">
        <p className="muted small">{t('auth.demo')}</p>
        <div className="demo-roles">
          {DEMO.map(([demoEmail, role, Icon]) => (
            <button key={demoEmail} className="role-card" disabled={busy}
                    onClick={() => submit(null, { email: demoEmail, password: 'demo12345' })}>
              <Icon size={22} />{t(`roles.${role}`)}
            </button>
          ))}
        </div>
      </div>
    </AuthLayout>
  )
}
