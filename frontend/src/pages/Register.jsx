// Регистрация соискателя или работодателя. Модератора создаёт только администратор.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { HOME_BY_ROLE, useAuth } from '../auth-context'
import Field from '../components/Field.jsx'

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
    <section className="auth">
      <h1>Регистрация</h1>
      <form className="stack" onSubmit={submit} noValidate>
        <fieldset className="role-pick">
          <legend>Я</legend>
          <label><input type="radio" name="role" value="seeker" checked={form.role === 'seeker'}
                        onChange={set('role')} /> ищу работу</label>
          <label><input type="radio" name="role" value="employer" checked={form.role === 'employer'}
                        onChange={set('role')} /> размещаю вакансии</label>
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
        {error && !Object.keys(fieldErrors).length && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Создаём…' : 'Создать аккаунт'}</button>
        <p className="muted small">Уже есть аккаунт? <Link to="/login">Войти</Link></p>
      </form>
    </section>
  )
}
