// Страница вакансии: индекс доверия и почему модель так решила, текст вакансии,
// история проверки и действия по ролям: соискатель откликается, сохраняет и жалуется,
// работодатель правит и отвечает на отклики, модератор принимает решение.
import { ArrowLeft, Check, Flag, Pencil, TriangleAlert, Minus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { api, date, plain, prob, trust } from '../api'
import { useAuth } from '../auth-context'
import ModerationActions from '../components/ModerationActions.jsx'
import { Reasons, TrustHero } from '../components/Trust.jsx'
import { Empty, ErrorNote, Skeleton } from '../components/UI.jsx'
import { SaveButton, VacancyMeta } from '../components/VacancyRow.jsx'
import { EDUCATION, EMPLOYMENT, EXPERIENCE, label } from '../labels'
import { useToast } from '../toast-context'

const STATUS = {
  published: 'Опубликована автоматически',
  review: 'На проверке у модератора',
  approved: 'Одобрена модератором',
  rejected: 'Снята с публикации',
}

export default function VacancyPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const notice = location.state?.notice  // 'created' | 'edited' — пришли сразу после сохранения
  const [v, setV] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/vacancies/${id}`).then(setV).catch(e => setError(e.message))
  }, [id, user])

  // Ссылка «Откликов: N» из кабинета ведёт на #applications — прокручиваем, когда блок появился
  const loaded = Boolean(v)
  useEffect(() => {
    if (loaded && location.hash) document.querySelector(location.hash)?.scrollIntoView({ behavior: 'smooth' })
  }, [loaded, location.hash])

  if (error) {
    return <div className="page"><Empty icon={TriangleAlert} title="Вакансия не найдена">
      <p className="muted">Возможно, её сняли с публикации или удалили.</p>
      <Link to="/" className="btn primary">К вакансиям</Link>
    </Empty></div>
  }
  if (!v) return <div className="page"><Skeleton rows={3} /></div>

  const live = v.status === 'published' || v.status === 'approved'
  const update = changes => setV(old => ({ ...old, ...changes }))

  return (
    <article>
      <section className="masthead vacancy-head">
        <div className="masthead-in">
          <div className="masthead-main">
            <button className="back" onClick={() => navigate(-1)}><ArrowLeft size={18} />Назад</button>
            <h1 className="v-title">{plain(v.title)}</h1>
            {v.company && <p className="v-company">{v.company}</p>}
            <VacancyMeta v={v} />
            <p className={`status-pill ${v.status}`}>{STATUS[v.status]}</p>
          </div>
          <div className="masthead-aside">
            <TrustHero prob={v.fake_prob} level={v.level} />
          </div>
        </div>
      </section>

      <div className="page v-grid">
        <div className="v-main">
          {notice && <Notice kind={notice} live={live} />}
          {v.complaints?.length > 0 && <Complaints items={v.complaints} />}
          <ModelDecision v={v} />
          <Texts v={v} />
          <Signals v={v} />
          {v.is_owner && <Applications vacancyId={v.id} />}
        </div>

        <aside className="v-side">
          <Actions v={v} user={user} live={live} update={update} />
          <History v={v} />
        </aside>
      </div>
    </article>
  )
}

function Notice({ kind, live }) {
  const text = live
    ? (kind === 'edited' ? 'Изменения сохранены, вакансия в ленте.' : 'Вакансия опубликована и уже видна в ленте.')
    : (kind === 'edited'
        ? 'Изменения сохранены. Модель проверила вакансию заново, и её посмотрит модератор.'
        : 'Вакансия отправлена модератору. Она появится в ленте после проверки.')
  return <p className={`banner ${live ? 'ok' : 'wait'}`} role="status">{text}</p>
}

// Действия справа: у каждой роли свои
function Actions({ v, user, live, update }) {
  if (user?.role === 'moderator') {
    if (v.status === 'rejected') return null
    return (
      <section className="panel">
        <h2>Решение модератора</h2>
        {v.complaints?.length > 0 && v.status !== 'review' && (
          <p className="muted small">Одобрение оставит вакансию в ленте и закроет жалобы.</p>
        )}
        <ModerationActions vacancyId={v.id} canApprove={v.status === 'review' || v.complaints?.length > 0}
                           onDone={updated => update({ ...updated, complaints: [] })} />
      </section>
    )
  }
  if (v.is_owner) {
    return (
      <section className="panel">
        <h2>Ваша вакансия</h2>
        {v.status === 'rejected' && v.moderator_comment && (
          <p className="banner bad">Причина: {v.moderator_comment}</p>
        )}
        <p className="muted small">
          После правки модель проверит вакансию заново. Если риск вырастет, её снова посмотрит модератор.
        </p>
        <Link to={`/employer/edit/${v.id}`} className="btn primary wide">
          <Pencil size={18} />{v.status === 'rejected' ? 'Исправить и отправить снова' : 'Изменить'}
        </Link>
      </section>
    )
  }
  if (!live) return null
  if (!user) {
    return (
      <section className="panel cta">
        <h2>Подходит?</h2>
        <p>Войдите как соискатель, чтобы откликнуться. Работодатель обязан ответить на каждый отклик.</p>
        <Link to="/login" className="btn primary wide">Войти и откликнуться</Link>
      </section>
    )
  }
  if (user.role !== 'seeker') return null
  return (
    <section className="panel">
      <ApplyBox v={v} onApplied={a => update({ my_application: a })} />
      <div className="side-actions">
        <SaveButton vacancyId={v.id} saved={v.saved} withText onChange={saved => update({ saved })} />
        <ComplaintBox v={v} onSent={() => update({ my_complaint: true })} />
      </div>
    </section>
  )
}

const APP_STATUS = { sent: 'Отклик отправлен, ждём ответа', invited: 'Вас пригласили', declined: 'Отказ' }

function ApplyBox({ v, onApplied }) {
  const toast = useToast()
  const [letter, setLetter] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const a = v.my_application
  if (a) {
    return <>
      <h2>Ваш отклик</h2>
      <p className={`app-status ${a.status}`}>{APP_STATUS[a.status]}</p>
      {a.reply && <blockquote className="reply">{a.reply}</blockquote>}
      <p className="muted small">Отправлен {date(a.created_at)}</p>
    </>
  }

  const apply = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onApplied(await api(`/vacancies/${v.id}/applications`, { method: 'POST', body: { cover_letter: letter } }))
      toast('Отклик отправлен')
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <form className="stack" onSubmit={apply}>
      <h2>Откликнуться</h2>
      <textarea rows={4} value={letter} onChange={e => setLetter(e.target.value)} maxLength={3000}
                placeholder="Пара слов о себе (необязательно)" aria-label="Сопроводительное письмо" />
      <button className="btn primary wide" disabled={busy}>{busy ? 'Отправляем…' : 'Откликнуться'}</button>
      <p className="muted small">Работодатель обязан ответить на каждый отклик.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
    </form>
  )
}

// Жалоба: второй рубеж после модели. Вакансия попадёт к модератору.
function ComplaintBox({ v, onSent }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [reasons, setReasons] = useState(null)
  const [reason, setReason] = useState('')
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (v.my_complaint) {
    return <p className="muted small complained"><Flag size={16} />Вы пожаловались. Вакансию проверит модератор.</p>
  }
  if (!open) {
    return (
      <button type="button" className="link-btn danger" onClick={() => {
        setOpen(true)
        if (!reasons) api('/complaint-reasons').then(setReasons).catch(e => setError(e.message))
      }}>
        <Flag size={16} />Пожаловаться
      </button>
    )
  }

  const send = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(`/vacancies/${v.id}/complaints`, { method: 'POST', body: { reason, comment } })
      toast('Жалоба отправлена модератору')
      onSent()
    } catch (err) {
      setError(err.fields?.comment || err.fields?.reason || err.message)
      setBusy(false)
    }
  }
  return (
    <form className="complaint stack" onSubmit={send}>
      <fieldset>
        <legend>Что не так с вакансией?</legend>
        {reasons && Object.entries(reasons).map(([key, text]) => (
          <label key={key} className="radio">
            <input type="radio" name="reason" value={key} checked={reason === key}
                   onChange={() => setReason(key)} />{text}
          </label>
        ))}
      </fieldset>
      <textarea rows={2} value={comment} onChange={e => setComment(e.target.value)} maxLength={500}
                placeholder={reason === 'other' ? 'Опишите, что не так' : 'Подробности (необязательно)'}
                aria-label="Подробности жалобы" />
      <div className="row">
        <button className="btn danger" disabled={busy || !reason}>Отправить жалобу</button>
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>Отмена</button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
    </form>
  )
}

// Для модератора: открытые жалобы соискателей
function Complaints({ items }) {
  return (
    <section className="panel alert">
      <h2><Flag size={20} />Жалобы соискателей: {items.length}</h2>
      <ul className="plain-list">
        {items.map(c => (
          <li key={c.id}><b>{c.reason_text}</b>{c.comment && ` — ${c.comment}`}
            <span className="muted small"> {date(c.created_at)}</span></li>
        ))}
      </ul>
    </section>
  )
}

// Индекс и что он означает при текущих порогах модели
function ModelDecision({ v }) {
  const { review_from: review, fake_from: fake } = v.thresholds
  const t = trust(v.fake_prob)
  const publishFrom = trust(review)
  let text
  if (v.fake_prob < review) {
    text = `Индекс ${t} — не ниже ${publishFrom}, поэтому модель опубликовала вакансию сама, без модератора.`
  } else {
    text = `Индекс ${t} — ниже ${publishFrom}, поэтому вакансия не публикуется автоматически и сначала её смотрит модератор.`
    if (v.fake_prob >= fake) text += ` Ниже ${trust(fake)} вакансия считается похожей на фейк и стоит в очереди первой.`
  }
  return (
    <section className="panel">
      <h2>Почему модель так решила</h2>
      <p>{text} <span className="muted">Вероятность фейка по оценке модели: {prob(v.fake_prob)}.</span></p>
      <Reasons reasons={v.reasons} />
      <p className="muted small">
        Каждый признак сдвигает решение. Длина полосы — сила влияния (вклад признака в XGBoost, метод SHAP).
      </p>
    </section>
  )
}

// История: размещение → проверка моделью → решение модератора
function History({ v }) {
  const steps = [
    { title: 'Размещена', text: `${date(v.created_at)}, ${v.employer?.name || 'работодатель'}` },
    {
      title: 'Проверена моделью',
      text: `Индекс ${trust(v.fake_prob)}: ${v.flagged ? 'отправлена модератору' : 'опубликована сразу'}`,
    },
  ]
  if (v.status === 'review') steps.push({ title: 'Ждёт модератора', text: 'Решение ещё не принято', state: 'pending' })
  if (v.status === 'approved') steps.push({ title: 'Одобрена модератором', text: date(v.moderated_at) })
  if (v.status === 'rejected') {
    steps.push({
      title: v.flagged ? 'Отклонена модератором' : 'Снята с публикации',
      text: [date(v.moderated_at), v.moderator_comment].filter(Boolean).join('. '),
      state: 'bad',
    })
  }
  return (
    <section className="panel">
      <h2>История проверки</h2>
      <ol className="timeline">
        {steps.map(s => (
          <li key={s.title} className={s.state || ''}>
            <b>{s.title}</b>
            <span className="muted small">{s.text}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

// Что модель «видит» в вакансии — те же признаки, что при обучении
function Signals({ v }) {
  const has = s => Boolean(s && String(s).trim())
  const words = s => (s ? String(s).trim().split(/\s+/).length : 0)
  const flags = [
    ['Логотип компании', v.has_company_logo],
    ['Вопросы к кандидату', v.has_questions],
    ['Указана зарплата', has(v.salary_range)],
    ['Описание компании', has(v.company_profile)],
    ['Требования к кандидату', has(v.requirements)],
    ['Условия и бонусы', has(v.benefits)],
    ['Удалённая работа', v.telecommuting],
  ]
  const values = [
    ['Длина описания', `${words(v.description)} слов`],
    ['Тип занятости', label(EMPLOYMENT, v.employment_type) || 'не указан'],
    ['Опыт', label(EXPERIENCE, v.required_experience) || 'не указан'],
    ['Образование', label(EDUCATION, v.required_education) || 'не указано'],
  ]
  return (
    <section className="panel">
      <h2>Что модель видит в вакансии</h2>
      <ul className="signals">
        {flags.map(([text, ok]) => (
          <li key={text} className={ok ? 'yes' : 'no'}>
            {ok ? <Check size={16} /> : <Minus size={16} />}{text}
          </li>
        ))}
      </ul>
      <dl className="facts">
        {values.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}
      </dl>
      <p className="muted small">
        Плюс TF-IDF по 1000 самым частым словам текста — отсюда признаки «Слово … в тексте».
      </p>
    </section>
  )
}

function Texts({ v }) {
  const parts = [
    ['Описание', v.description],
    ['Требования', v.requirements],
    ['Условия', v.benefits],
    ['О компании', v.company_profile],
  ].filter(([, text]) => text)
  return (
    <section className="panel prose">
      {parts.map(([title, text]) => (
        <div key={title} className="text-part">
          <h2>{title}</h2>
          <p className="desc">{plain(text)}</p>
        </div>
      ))}
    </section>
  )
}

// Для автора вакансии: отклики и ответ на каждый
const APP_STATUS_EMPLOYER = { invited: 'Приглашён', declined: 'Отказ' }

function Applications({ vacancyId }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/vacancies/${vacancyId}/applications`).then(setItems).catch(e => setError(e.message))
  }, [vacancyId])

  const replace = updated => setItems(list => list.map(a => (a.id === updated.id ? updated : a)))

  return (
    <section className="panel" id="applications">
      <h2>Отклики <span className="muted">{items?.length ?? ''}</span></h2>
      {error && <ErrorNote>{error}</ErrorNote>}
      {items?.length === 0 && <p className="muted">Откликов пока нет.</p>}
      <ul className="apps">
        {items?.map(a => (
          <li key={a.id}>
            <span className="avatar small" aria-hidden="true">{a.seeker.name.trim()[0]}</span>
            <div className="grow">
              <b>{a.seeker.name}</b>
              <span className="muted small">{a.seeker.email}, {date(a.created_at)}</span>
              {a.cover_letter && <p>{a.cover_letter}</p>}
              {a.status === 'sent'
                ? <ReplyForm app={a} onDone={replace} />
                : <p className={`app-status ${a.status}`}>{APP_STATUS_EMPLOYER[a.status]}: «{a.reply}»</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ReplyForm({ app, onDone }) {
  const toast = useToast()
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')

  const send = async status => {
    setError('')
    try {
      onDone(await api(`/applications/${app.id}`, { method: 'PATCH', body: { status, reply } }))
      toast(status === 'invited' ? 'Приглашение отправлено' : 'Отказ отправлен')
    } catch (e) {
      setError(e.fields?.reply || e.message)
    }
  }
  return (
    <div className="stack">
      <textarea rows={2} value={reply} onChange={e => setReply(e.target.value)} maxLength={2000}
                placeholder="Ответ кандидату" aria-label="Ответ кандидату" />
      <div className="row">
        <button className="btn primary" onClick={() => send('invited')}>Пригласить</button>
        <button className="btn ghost danger" onClick={() => send('declined')}>Отказать</button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  )
}
