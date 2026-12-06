// Страница вакансии: текст, решение модели и почему, история проверки,
// и действия для каждой роли (модератор решает, соискатель откликается, работодатель отвечает).
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { api, date, pct, place, plain, prob } from '../api'
import { useAuth } from '../auth-context'
import ModerationActions from '../components/ModerationActions.jsx'
import { LevelBadge, ProbBar, Reasons } from '../components/Trust.jsx'

const STATUS = {
  published: 'Опубликована автоматически',
  review: 'На проверке у модератора',
  approved: 'Одобрена модератором',
  rejected: 'Отклонена',
}

export default function VacancyPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const justCreated = useLocation().state?.created  // пришли сюда сразу после публикации
  const [v, setV] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/vacancies/${id}`).then(setV).catch(e => setError(e.message))
  }, [id, user])

  if (error) return <p className="error pad">{error} <Link to="/">К вакансиям</Link></p>
  if (!v) return <p className="muted pad">Загрузка…</p>

  const isModerator = user?.role === 'moderator'
  const live = v.status === 'published' || v.status === 'approved'

  return (
    <article className="vacancy">
      <button className="back" onClick={() => navigate(-1)}>Назад</button>

      {justCreated && (
        <p className={`banner ${live ? 'ok' : 'wait'}`} role="status">
          {live
            ? 'Вакансия опубликована и уже видна в ленте.'
            : 'Вакансия отправлена модератору. Она появится в ленте после проверки.'}
        </p>
      )}

      <header className="v-head">
        <h1 className="v-title">{plain(v.title)}</h1>
        <p className="v-meta">
          {[v.company, place(v.location), v.employment_type, v.telecommuting && 'удалённо']
            .filter(Boolean).join(', ')}
        </p>
        <div className="row wrap">
          <LevelBadge level={v.level} />
          <span className={`status ${v.status}`}>{STATUS[v.status]}</span>
          {v.salary_range && <span className="status">Зарплата: {v.salary_range}</span>}
        </div>
      </header>

      <div className="v-grid">
        <aside className="v-side">
          <ModelDecision v={v} />
          <History v={v} />
          {isModerator && v.status !== 'rejected' && (
            <section className="panel">
              <h2>Решение модератора</h2>
              <ModerationActions vacancyId={v.id} canApprove={v.status === 'review'}
                                 onDone={updated => setV({ ...v, ...updated })} />
            </section>
          )}
          {live && <ApplyBox v={v} user={user} onApplied={a => setV({ ...v, my_application: a })} />}
        </aside>

        <div className="v-main">
          <section className="panel">
            <h2>Почему модель так решила</h2>
            <p className="muted small">
              Каждый признак сдвигает решение модели. Красная полоса тянет к «фейку», зелёная —
              к «живой», длина — сила влияния (вклад признака в XGBoost, метод SHAP).
            </p>
            <Reasons reasons={v.reasons} />
          </section>
          <Signals v={v} />
          <Texts v={v} />
          {v.is_owner && <Applications vacancyId={v.id} />}
        </div>
      </div>
    </article>
  )
}

// Вероятность фейка и что она означает при текущих порогах
function ModelDecision({ v }) {
  const { review_from: review, fake_from: fake } = v.thresholds
  let text
  if (v.fake_prob < review) {
    text = `Это ниже порога ${pct(review)}, поэтому модель опубликовала вакансию сама, без модератора.`
  } else {
    text = `Это выше порога ${pct(review)}, поэтому вакансия не публикуется автоматически и уходит модератору.`
    if (v.fake_prob >= fake) text += ` Выше ${pct(fake)} — «похожа на фейк», в очереди она стоит первой.`
  }
  return (
    <section className="panel">
      <h2>Решение модели</h2>
      <p className={`big-prob ${v.level.code}`}>{prob(v.fake_prob)}</p>
      <p className="muted small">вероятность, что вакансия фейковая</p>
      <ProbBar prob={v.fake_prob} code={v.level.code} />
      <div className="scale"><span>0</span><span>{pct(review)}</span><span>{pct(fake)}</span><span>100</span></div>
      <p className="small">{text}</p>
    </section>
  )
}

// История: размещение → проверка моделью → решение модератора. Это последовательность шагов.
function History({ v }) {
  const steps = [
    { title: 'Размещена', text: `${date(v.created_at)}, ${v.employer?.name || 'работодатель'}` },
    {
      title: 'Проверена моделью',
      text: v.flagged ? `${prob(v.fake_prob)} — отправлена модератору` : `${prob(v.fake_prob)} — опубликована сразу`,
    },
  ]
  if (v.status === 'review') steps.push({ title: 'Ждёт модератора', text: 'Решение ещё не принято', pending: true })
  if (v.status === 'approved') steps.push({ title: 'Одобрена модератором', text: date(v.moderated_at) })
  if (v.status === 'rejected') {
    steps.push({
      title: v.flagged ? 'Отклонена модератором' : 'Снята с публикации',
      text: [date(v.moderated_at), v.moderator_comment].filter(Boolean).join('. '),
      bad: true,
    })
  }
  return (
    <section className="panel">
      <h2>История проверки</h2>
      <ol className="timeline">
        {steps.map(s => (
          <li key={s.title} className={s.pending ? 'pending' : s.bad ? 'bad' : ''}>
            <b>{s.title}</b>
            <span className="muted small">{s.text}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

// Что модель «видит» в вакансии — те же признаки, что использовались при обучении
function Signals({ v }) {
  const has = s => Boolean(s && String(s).trim())
  const words = s => (s ? String(s).trim().split(/\s+/).length : 0)
  const rows = [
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
    ['Тип занятости', v.employment_type || 'не указан'],
    ['Опыт', v.required_experience || 'не указан'],
    ['Образование', v.required_education || 'не указано'],
  ]
  return (
    <section className="panel">
      <h2>Что модель видит в вакансии</h2>
      <ul className="signals">
        {rows.map(([label, ok]) => (
          <li key={label} className={ok ? 'yes' : 'no'}>
            <span className="mark" aria-hidden="true">{ok ? '✓' : '—'}</span>
            {label}<span className="muted">{ok ? 'есть' : 'нет'}</span>
          </li>
        ))}
        {values.map(([label, value]) => (
          <li key={label}><span className="mark" aria-hidden="true">·</span>{label}<span className="muted">{value}</span></li>
        ))}
      </ul>
      <p className="muted small">
        Плюс TF-IDF по 1000 самым частым словам текста — отсюда признаки «Слово … в тексте».
      </p>
    </section>
  )
}

function Texts({ v }) {
  const parts = [
    ['О компании', v.company_profile],
    ['Описание', v.description],
    ['Требования', v.requirements],
    ['Условия', v.benefits],
  ].filter(([, text]) => text)
  return (
    <section className="panel">
      <h2>Текст вакансии</h2>
      {parts.map(([title, text]) => (
        <div key={title} className="text-part">
          <h3>{title}</h3>
          <p className="desc">{plain(text)}</p>
        </div>
      ))}
    </section>
  )
}

// Отклик соискателя и ответ работодателя
const APP_STATUS = { sent: 'Отклик отправлен, ждёт ответа', invited: 'Вас пригласили', declined: 'Отказ' }
const APP_STATUS_EMPLOYER = { invited: 'Приглашён', declined: 'Отказ' }

function ApplyBox({ v, user, onApplied }) {
  const [letter, setLetter] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!user) {
    return <section className="panel"><p><Link to="/login">Войдите как соискатель</Link>, чтобы откликнуться.</p></section>
  }
  if (user.role !== 'seeker') return null

  const a = v.my_application
  if (a) {
    return (
      <section className="panel">
        <h2>Ваш отклик</h2>
        <p className={`app-status ${a.status}`}>{APP_STATUS[a.status]}</p>
        {a.reply && <p>«{a.reply}»</p>}
        <p className="muted small">Отправлен {date(a.created_at)}</p>
      </section>
    )
  }

  const apply = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onApplied(await api(`/vacancies/${v.id}/applications`, { method: 'POST', body: { cover_letter: letter } }))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <section className="panel">
      <h2>Откликнуться</h2>
      <form className="stack" onSubmit={apply}>
        <textarea rows={4} value={letter} onChange={e => setLetter(e.target.value)} maxLength={3000}
                  placeholder="Пара слов о себе (необязательно)" aria-label="Сопроводительное письмо" />
        <button className="btn primary" disabled={busy}>Откликнуться</button>
        <p className="muted small">Работодатель обязан ответить на каждый отклик.</p>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </section>
  )
}

// Для автора вакансии: отклики и ответ на каждый
function Applications({ vacancyId }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/vacancies/${vacancyId}/applications`).then(setItems).catch(e => setError(e.message))
  }, [vacancyId])

  const replace = updated => setItems(list => list.map(a => (a.id === updated.id ? updated : a)))

  return (
    <section className="panel">
      <h2>Отклики <span className="muted">{items?.length ?? ''}</span></h2>
      {error && <p className="error">{error}</p>}
      {items?.length === 0 && <p className="muted">Откликов пока нет.</p>}
      <ul className="list">
        {items?.map(a => (
          <li key={a.id} className="app">
            <div className="grow">
              <b>{a.seeker.name}</b>
              <span className="muted small">{a.seeker.email}, {date(a.created_at)}</span>
              {a.cover_letter && <p className="small">{a.cover_letter}</p>}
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
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')

  const send = async status => {
    setError('')
    try {
      onDone(await api(`/applications/${app.id}`, { method: 'PATCH', body: { status, reply } }))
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
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
