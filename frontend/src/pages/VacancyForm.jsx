// Размещение и правка вакансии. Пока работодатель заполняет форму, модель проверяет текст
// и показывает индекс доверия: опубликуется ли вакансия сразу или уйдёт модератору.
import { Lightbulb, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api, trust } from '../api'
import { useAuth } from '../auth-context'
import Field from '../components/Field.jsx'
import { Reasons, TrustTile } from '../components/Trust.jsx'
import { ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'
import ru from '../i18n/ru'
import { useI18n } from '../i18n-context'

const EMPTY = {
  title: '', company: '', location: '', salary_range: '', company_profile: '',
  description: '', requirements: '', benefits: '', employment_type: '',
  required_experience: '', required_education: '',
  has_company_logo: false, has_questions: false, telecommuting: false,
}
// поле формы, подпись (form.*), группа значений в словаре (значения — как в датасете)
const SELECTS = [
  ['employment_type', 'employment', 'employment'],
  ['required_experience', 'experience', 'experience'],
  ['required_education', 'education', 'education'],
]
const CHECK_DELAY_MS = 800

export default function VacancyForm() {
  const { id } = useParams()        // есть id — правка, нет — новая вакансия
  const editing = Boolean(id)
  const { user } = useAuth()
  const { t, cat, lang } = useI18n()
  const navigate = useNavigate()
  const [form, setForm] = useState(editing ? null : { ...EMPTY, company: user.company || '' })
  const [check, setCheck] = useState(null)        // последний результат модели
  const [checking, setChecking] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [exampleLabel, setExampleLabel] = useState(null)  // 'real' | 'fake' — метка из датасета
  const lastRequest = useRef(0)

  // Правка: загружаем вакансию и берём из неё только поля формы
  useEffect(() => {
    if (!editing) return
    api(`/vacancies/${id}`)
      .then(v => setForm(Object.fromEntries(Object.keys(EMPTY).map(k => [k, v[k] ?? EMPTY[k]]))))
      .catch(e => setError(e.message))
  }, [editing, id])

  const ready = Boolean(form) && form.title.trim() !== '' && form.description.trim().length >= 30

  // Живая проверка: запрос уходит через 0,8 с после того, как человек перестал печатать.
  // Так модель не дёргается на каждую букву (и не упирается в лимит 30 запросов в минуту).
  useEffect(() => {
    if (!ready) return undefined
    const timer = setTimeout(async () => {
      const requestNo = ++lastRequest.current
      setChecking(true)
      try {
        const result = await api('/predict', { method: 'POST', body: form })
        // Пока шёл запрос, человек мог напечатать ещё — показываем только самый свежий ответ
        if (requestNo === lastRequest.current) setCheck(result)
      } catch (e) {
        if (requestNo === lastRequest.current) setCheck({ error: e.message })
      } finally {
        if (requestNo === lastRequest.current) setChecking(false)
      }
    }, CHECK_DELAY_MS)
    return () => clearTimeout(timer)  // напечатали ещё — старый таймер отменяется
  }, [form, ready, lang])  // lang: причины модели приходят на языке интерфейса

  const set = name => e => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setForm(f => ({ ...f, [name]: value }))
    setExampleLabel(null)  // форму изменили — это уже не пример из датасета
  }

  const fillExample = async kind => {
    try {
      const { vacancy, label } = await api(`/examples/${kind}`)
      setForm({ ...EMPTY, ...vacancy, company: vacancy.company || user.company || '' })
      setExampleLabel(label)
      setFieldErrors({})
    } catch (e) {
      setError(e.message)
    }
  }

  const submit = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setFieldErrors({})
    try {
      const v = editing
        ? await api(`/vacancies/${id}`, { method: 'PUT', body: form })
        : await api('/vacancies', { method: 'POST', body: form })
      navigate(`/vacancy/${v.id}`, { state: { notice: editing ? 'edited' : 'created' } })
    } catch (err) {
      setFieldErrors(err.fields || {})
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <>
      <Masthead
        title={t(editing ? 'form.editTitle' : 'form.newTitle')}
        lead={t(editing ? 'form.editLead' : 'form.newLead')}
      >
        {!editing && (
          <div className="demo-fill">
            <Sparkles size={18} aria-hidden="true" />
            <span>{t('form.demo')}</span>
            <button type="button" className="chip on-brand" onClick={() => fillExample('real')}>{t('form.demoReal')}</button>
            <button type="button" className="chip on-brand" onClick={() => fillExample('fake')}>{t('form.demoFake')}</button>
          </div>
        )}
      </Masthead>

      <div className="page">
        {!form && !error && <Skeleton rows={3} />}
        {!form && error && <ErrorNote>{error}</ErrorNote>}
        {form && (
          <div className="form-grid">
            <form className="panel form" onSubmit={submit} noValidate>
              <fieldset>
                <legend>{t('form.position')}</legend>
                <Field label={t('form.title')} required error={fieldErrors.title}>
                  <input value={form.title} onChange={set('title')} maxLength={150} />
                </Field>
                <div className="two">
                  <Field label={t('form.company')} error={fieldErrors.company}>
                    <input value={form.company} onChange={set('company')} maxLength={120} />
                  </Field>
                  <Field label={t('form.city')} error={fieldErrors.location}>
                    <input value={form.location} onChange={set('location')} maxLength={120} />
                  </Field>
                </div>
                <Field label={t('form.salary')} hint={t('form.salaryHint')} error={fieldErrors.salary_range}>
                  <input value={form.salary_range} onChange={set('salary_range')} maxLength={60} />
                </Field>
                <div className="three">
                  {SELECTS.map(([name, text, group]) => (
                    <Field key={name} label={t(`form.${text}`)} error={fieldErrors[name]}>
                      <select value={form[name]} onChange={set(name)}>
                        <option value="">{t('common.notSpecified')}</option>
                        {Object.keys(ru[group]).map(value => <option key={value} value={value}>{cat(group, value)}</option>)}
                      </select>
                    </Field>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend>{t('form.textSection')}</legend>
                <Field label={t('form.description')} required hint={t('form.descriptionHint')} error={fieldErrors.description}>
                  <textarea rows={7} value={form.description} onChange={set('description')} maxLength={10000} />
                </Field>
                <Field label={t('form.requirements')} error={fieldErrors.requirements}>
                  <textarea rows={3} value={form.requirements} onChange={set('requirements')} maxLength={5000} />
                </Field>
                <Field label={t('form.benefits')} error={fieldErrors.benefits}>
                  <textarea rows={3} value={form.benefits} onChange={set('benefits')} maxLength={5000} />
                </Field>
                <Field label={t('form.profile')} error={fieldErrors.company_profile}>
                  <textarea rows={3} value={form.company_profile} onChange={set('company_profile')} maxLength={5000} />
                </Field>
              </fieldset>

              <fieldset className="checks">
                <legend>{t('form.extra')}</legend>
                <label><input type="checkbox" checked={form.has_company_logo} onChange={set('has_company_logo')} />{t('form.hasLogo')}</label>
                <label><input type="checkbox" checked={form.has_questions} onChange={set('has_questions')} />{t('form.hasQuestions')}</label>
                <label><input type="checkbox" checked={form.telecommuting} onChange={set('telecommuting')} />{t('form.remote')}</label>
              </fieldset>

              {error && <ErrorNote>{error}</ErrorNote>}
              <div className="row">
                <button className="btn primary big" disabled={busy}>
                  {t(busy ? 'form.saving' : editing ? 'form.save' : 'form.publish')}
                </button>
                {editing && <button type="button" className="btn ghost big" onClick={() => navigate(-1)}>{t('common.cancel')}</button>}
              </div>
            </form>

            <LiveCheck ready={ready} check={check} checking={checking} exampleLabel={exampleLabel}
                       noProfile={!form.company_profile.trim()} />
          </div>
        )}
      </div>
    </>
  )
}

function LiveCheck({ ready, check, checking, exampleLabel, noProfile }) {
  const { t } = useI18n()
  const language = check?.text?.language
  let body
  if (!ready) {
    body = <p className="muted">{t('form.checkEmpty')}</p>
  } else if (!check) {
    body = <p className="muted">{t('form.checking')}</p>
  } else if (check.error) {
    body = <ErrorNote>{check.error}</ErrorNote>
  } else {
    const code = check.level.code
    body = <>
      <div className="live-score">
        <TrustTile prob={check.fake_prob} code={code} />
        <p className={`verdict ${code}`}>
          {t(code === 'live' ? 'form.willPublish' : 'form.willReview')}
          <small className="muted">
            {t('trust.index', { n: trust(check.fake_prob) })}{checking && t('form.updating')}
          </small>
        </p>
      </div>
      {exampleLabel && !checking && <ExampleTruth label={exampleLabel} code={code} />}
      {(language === 'ru' || language === 'kk') && (
        <p className="muted small">
          {t('form.language', { language: t(`form.languages.${language}`), n: check.text.matched })}
        </p>
      )}
      {code !== 'live' && noProfile && (
        <p className="tip">
          <Lightbulb size={18} aria-hidden="true" />
          {t('form.profileTip')}
        </p>
      )}
      <h3>{t('form.strongest')}</h3>
      <Reasons reasons={check.reasons} compact />
    </>
  }
  return (
    <aside className="panel live-check" aria-live="polite">
      <h2>{t('form.checkTitle')}</h2>
      {body}
      <p className="muted small">{t('form.nothingSaved')}</p>
    </aside>
  )
}

// Для примеров из датасета известен правильный ответ — показываем, совпал ли с ним ответ модели
function ExampleTruth({ label, code }) {
  const { t } = useI18n()
  const modelSaysFake = code !== 'live'
  const right = modelSaysFake === (label === 'fake')
  return (
    <p className={`truth ${right ? 'right' : 'wrong'}`}>
      {t(label === 'fake' ? 'form.truthFake' : 'form.truthReal')}{' '}
      {t(right ? 'form.truthRight' : label === 'fake' ? 'form.truthMissed' : 'form.truthFalseAlarm')}
    </p>
  )
}
