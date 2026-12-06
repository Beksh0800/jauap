// Регистрация соискателя или работодателя. Модератора создаёт только администратор.
import { Briefcase, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { HOME_BY_ROLE, useAuth } from '../auth-context'
import AuthLayout from '../components/AuthLayout.jsx'
import Field from '../components/Field.jsx'
import { ErrorNote } from '../components/UI.jsx'

const ROLES = [['seeker', 'Ищу работу', UserRound], ['employer', 'Нанимаю', Briefcase]]

export default function Register() {
  const { register } = useAuth()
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
      <h1>Регистрация</h1>
      <form className="stack" onSubmit={submit} noValidate>
        <fieldset className="demo-roles two" aria-label="Кто вы">
          {ROLES.map(([value, label, Icon]) => (
            <label key={value} className={form.role === value ? 'role-card on' : 'role-card'}>
              <input type="radio" name="role" value={value} checked={form.role === value}
                     onChange={set('role')} className="visually-hidden" />
              <Icon size={22} />{label}
            </label>
          ))}
        </fieldset>
        <Field label="Имя" error={fieldErrors.name}>
          <input value={form.name} onChange={set('name')} maxLength={80} autoComplete="name" />
        </Field>
        {form.role === 'employer' && (
          <Field label="Компания" error={fieldErrors.company}>
            <input value={form.company} onChange={set('company')} maxLength={120} autoComplete="organization" />
          </Field>
        )}
        <Field label="E-mail" error={fieldErrors.email}>
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" />
        </Field>
        <Field label="Пароль" hint="Не меньше 8 символов" error={fieldErrors.password}>
          <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        {error && !Object.keys(fieldErrors).length && <ErrorNote>{error}</ErrorNote>}
        <button className="btn primary big wide" disabled={busy}>{busy ? 'Создаём…' : 'Создать аккаунт'}</button>
        <p className="muted small">Уже есть аккаунт? <Link to="/login">Войти</Link></p>
      </form>
    </AuthLayout>
  )
}
