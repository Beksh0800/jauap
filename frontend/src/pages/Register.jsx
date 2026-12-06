// Регистрация соискателя или работодателя. Модератора создаёт только администратор.
import { Briefcase, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { HOME_BY_ROLE, useAuth } from '../auth-context'
import AuthLayout from '../components/AuthLayout.jsx'
import Field from '../components/Field.jsx'
import { ErrorNote } from '../components/UI.jsx'
import { useI18n } from '../i18n-context'

const ROLES = [['seeker', UserRound], ['employer', Briefcase]]

export default function Register() {
  const { register } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const [form, setForm] = useState({ role: 'seeker', name: '', email: '', password: '', company: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = name => e => setForm(f => ({ ...f, [name]: e.target.value }))

  const submit = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setFieldErrors({})
    try {
      const user = await register(form)
      navigate(HOME_BY_ROLE[user.role])
    } catch (err) {
      setFieldErrors(err.fields || {})
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <h1>{t('auth.registerTitle')}</h1>
      <form className="stack" onSubmit={submit} noValidate>
        <fieldset className="demo-roles two" aria-label={t('auth.who')}>
          {ROLES.map(([value, Icon]) => (
            <label key={value} className={form.role === value ? 'role-card on' : 'role-card'}>
              <input type="radio" name="role" value={value} checked={form.role === value}
                     onChange={set('role')} className="visually-hidden" />
              <Icon size={22} />{t(`auth.${value}`)}
            </label>
          ))}
        </fieldset>
        <Field label={t('auth.name')} error={fieldErrors.name}>
          <input value={form.name} onChange={set('name')} maxLength={80} autoComplete="name" />
        </Field>
        {form.role === 'employer' && (
          <Field label={t('auth.company')} error={fieldErrors.company}>
            <input value={form.company} onChange={set('company')} maxLength={120} autoComplete="organization" />
          </Field>
        )}
        <Field label={t('auth.email')} error={fieldErrors.email}>
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" />
        </Field>
        <Field label={t('auth.password')} hint={t('auth.passwordHint')} error={fieldErrors.password}>
          <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        {error && !Object.keys(fieldErrors).length && <ErrorNote>{error}</ErrorNote>}
        <button className="btn primary big wide" disabled={busy}>{t(busy ? 'auth.creating' : 'auth.create')}</button>
        <p className="muted small">{t('auth.haveAccount')} <Link to="/login">{t('auth.toLogin')}</Link></p>
      </form>
    </AuthLayout>
  )
}
