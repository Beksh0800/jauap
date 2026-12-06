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
import { EDUCATION, EMPLOYMENT, EXPERIENCE } from '../labels'

const EMPTY = {
  title: '', company: '', location: '', salary_range: '', company_profile: '',
  description: '', requirements: '', benefits: '', employment_type: '',
  required_experience: '', required_education: '',
  has_company_logo: false, has_questions: false, telecommuting: false,
}
const SELECTS = [
  ['employment_type', 'Тип занятости', EMPLOYMENT],
  ['required_experience', 'Требуемый опыт', EXPERIENCE],
  ['required_education', 'Образование', EDUCATION],
]
const CHECK_DELAY_MS = 800

export default function VacancyForm() {
  const { id } = useParams()        // есть id — правка, нет — новая вакансия
  const editing = Boolean(id)
  const { user } = useAuth()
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
  }, [form, ready])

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
        title={editing ? 'Правка вакансии' : 'Новая вакансия'}
        lead={editing
          ? 'После сохранения модель проверит вакансию заново. Если индекс доверия упадёт ниже порога, её снова посмотрит модератор.'
          : 'Модель проверяет вакансию, пока вы её пишете. Вакансии с высоким индексом доверия публикуются сразу, остальные сначала смотрит модератор.'}
      >
        {!editing && (
          <div className="demo-fill">
            <Sparkles size={18} aria-hidden="true" />
            <span>Для демонстрации:</span>
            <button type="button" className="chip on-brand" onClick={() => fillExample('real')}>настоящая вакансия</button>
            <button type="button" className="chip on-brand" onClick={() => fillExample('fake')}>фейковая</button>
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
                <legend>Должность</legend>
                <Field label="Название должности" required error={fieldErrors.title}>
                  <input value={form.title} onChange={set('title')} maxLength={150} />
                </Field>
                <div className="two">
                  <Field label="Компания" error={fieldErrors.company}>
                    <input value={form.company} onChange={set('company')} maxLength={120} />
                  </Field>
                  <Field label="Город" error={fieldErrors.location}>
                    <input value={form.location} onChange={set('location')} maxLength={120} />
                  </Field>
                </div>
                <Field label="Зарплата" hint="Например, 400 000–600 000 ₸" error={fieldErrors.salary_range}>
                  <input value={form.salary_range} onChange={set('salary_range')} maxLength={60} />
                </Field>
                <div className="three">
                  {SELECTS.map(([name, text, options]) => (
                    <Field key={name} label={text} error={fieldErrors[name]}>
                      <select value={form[name]} onChange={set(name)}>
                        <option value="">Не указано</option>
                        {Object.entries(options).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
                      </select>
                    </Field>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend>Текст вакансии</legend>
                <Field label="Описание" required hint="Не меньше 30 символов" error={fieldErrors.description}>
                  <textarea rows={7} value={form.description} onChange={set('description')} maxLength={10000} />
                </Field>
                <Field label="Требования к кандидату" error={fieldErrors.requirements}>
                  <textarea rows={3} value={form.requirements} onChange={set('requirements')} maxLength={5000} />
                </Field>
                <Field label="Условия и бонусы" error={fieldErrors.benefits}>
                  <textarea rows={3} value={form.benefits} onChange={set('benefits')} maxLength={5000} />
                </Field>
                <Field label="О компании" error={fieldErrors.company_profile}>
                  <textarea rows={3} value={form.company_profile} onChange={set('company_profile')} maxLength={5000} />
                </Field>
              </fieldset>

              <fieldset className="checks">
                <legend>Дополнительно</legend>
                <label><input type="checkbox" checked={form.has_company_logo} onChange={set('has_company_logo')} />У компании есть логотип</label>
                <label><input type="checkbox" checked={form.has_questions} onChange={set('has_questions')} />Есть вопросы к кандидату</label>
                <label><input type="checkbox" checked={form.telecommuting} onChange={set('telecommuting')} />Удалённая работа</label>
              </fieldset>

              {error && <ErrorNote>{error}</ErrorNote>}
              <div className="row">
                <button className="btn primary big" disabled={busy}>
                  {busy ? 'Сохраняем…' : editing ? 'Сохранить изменения' : 'Опубликовать'}
                </button>
                {editing && <button type="button" className="btn ghost big" onClick={() => navigate(-1)}>Отмена</button>}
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

const LANGUAGES = { ru: 'русском', kk: 'казахском' }

function LiveCheck({ ready, check, checking, exampleLabel, noProfile }) {
  let body
  if (!ready) {
    body = <p className="muted">Заполните название и описание — модель оценит вакансию, пока вы пишете.</p>
  } else if (!check) {
    body = <p className="muted">Проверяем…</p>
  } else if (check.error) {
    body = <ErrorNote>{check.error}</ErrorNote>
  } else {
    const code = check.level.code
    body = <>
      <div className="live-score">
        <TrustTile prob={check.fake_prob} code={code} />
        <p className={`verdict ${code}`}>
          {code === 'live' ? 'Появится в ленте сразу после публикации' : 'Перед публикацией вакансию проверит модератор'}
          <small className="muted">
            Индекс доверия {trust(check.fake_prob)} из 100{checking && ', обновляется…'}
          </small>
        </p>
      </div>
      {exampleLabel && !checking && <ExampleTruth label={exampleLabel} code={code} />}
      {LANGUAGES[check.text?.language] && (
        <p className="muted small">
          Текст на {LANGUAGES[check.text.language]}: модель обучена на английских вакансиях,
          поэтому слова сопоставляются с её словарём. Распознано слов: {check.text.matched}.
        </p>
      )}
      {code !== 'live' && noProfile && (
        <p className="tip">
          <Lightbulb size={18} aria-hidden="true" />
          Добавьте пару предложений в поле «О компании». У мошеннических вакансий его почти
          никогда нет, поэтому без него модель относится к вакансии строже.
        </p>
      )}
      <h3>Что влияет сильнее всего</h3>
      <Reasons reasons={check.reasons} compact />
    </>
  }
  return (
    <aside className="panel live-check" aria-live="polite">
      <h2>Проверка модели</h2>
      {body}
      <p className="muted small">Проверка ничего не сохраняет.</p>
    </aside>
  )
}

// Для примеров из датасета известен правильный ответ — показываем, совпал ли с ним ответ модели
function ExampleTruth({ label, code }) {
  const modelSaysFake = code !== 'live'
  const right = modelSaysFake === (label === 'fake')
  return (
    <p className={`truth ${right ? 'right' : 'wrong'}`}>
      В датасете эта вакансия {label === 'fake' ? 'фейковая' : 'настоящая'}.{' '}
      {right
        ? 'Модель ответила верно.'
        : label === 'fake'
          ? 'Модель её пропустила: так бывает примерно с каждым пятым фейком (полнота около 80 %). Такие вакансии ловят модератор и жалобы.'
          : 'Модель подняла ложную тревогу: вакансию проверит модератор и одобрит.'}
    </p>
  )
}
