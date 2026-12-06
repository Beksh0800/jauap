// Страница вакансии: индекс доверия и почему модель так решила, текст вакансии,
// история проверки и действия по ролям: соискатель откликается, сохраняет и жалуется,
// работодатель правит и отвечает на отклики, модератор принимает решение.
import { ArrowLeft, Check, Flag, Languages, Minus, Pencil, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { api, plain, shown, trust } from '../api'
import { useAuth } from '../auth-context'
import { useI18n } from '../i18n-context'
import ModerationActions from '../components/ModerationActions.jsx'
import { Reasons, TrustHero } from '../components/Trust.jsx'
import { Empty, ErrorNote, Skeleton } from '../components/UI.jsx'
import { SaveButton, VacancyMeta } from '../components/VacancyRow.jsx'
import { useToast } from '../toast-context'

export default function VacancyPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const notice = location.state?.notice  // 'created' | 'edited' — пришли сразу после сохранения
  const [v, setV] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/vacancies/${id}`).then(setV).catch(e => setError(e.message))
  }, [id, user, lang])  // lang: причины модели и уровень приходят с сервера на языке интерфейса

  // Ссылка «Откликов: N» из кабинета ведёт на #applications — прокручиваем, когда блок появился
  const loaded = Boolean(v)
  useEffect(() => {
    if (loaded && location.hash) document.querySelector(location.hash)?.scrollIntoView({ behavior: 'smooth' })
  }, [loaded, location.hash])

  if (error) {
    return <div className="page"><Empty icon={TriangleAlert} title={t('vacancy.notFoundTitle')}>
      <p className="muted">{t('vacancy.notFoundText')}</p>
      <Link to="/" className="btn primary">{t('common.toFeed')}</Link>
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
            <button className="back" onClick={() => navigate(-1)}><ArrowLeft size={18} />{t('common.back')}</button>
            <h1 className="v-title">{plain(shown(v, 'title'))}</h1>
            {v.company && <p className="v-company">{v.company}</p>}
            <VacancyMeta v={v} />
            <p className={`status-pill ${v.status}`}>{t(`vacancy.status.${v.status}`)}</p>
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
  const { t } = useI18n()
  const text = t(`vacancy.notice.${kind === 'edited' ? 'edited' : 'created'}${live ? 'Live' : 'Review'}`)
  return <p className={`banner ${live ? 'ok' : 'wait'}`} role="status">{text}</p>
}

// Действия справа: у каждой роли свои
function Actions({ v, user, live, update }) {
  const { t } = useI18n()
  if (user?.role === 'moderator') {
    if (v.status === 'rejected') return null
    return (
      <section className="panel">
        <h2>{t('vacancy.moderatorDecision')}</h2>
        {v.complaints?.length > 0 && v.status !== 'review' && (
          <p className="muted small">{t('vacancy.approveClosesComplaints')}</p>
        )}
        <ModerationActions vacancyId={v.id} canApprove={v.status === 'review' || v.complaints?.length > 0}
                           onDone={updated => update({ ...updated, complaints: [] })} />
      </section>
    )
  }
  if (v.is_owner) {
    return (
      <section className="panel">
        <h2>{t('vacancy.yours')}</h2>
        {v.status === 'rejected' && v.moderator_comment && (
          <p className="banner bad">{t('vacancy.rejectReason', { text: v.moderator_comment })}</p>
        )}
        <p className="muted small">{t('vacancy.editHint')}</p>
        <Link to={`/employer/edit/${v.id}`} className="btn primary wide">
          <Pencil size={18} />{t(v.status === 'rejected' ? 'vacancy.fixAndResend' : 'vacancy.edit')}
        </Link>
      </section>
    )
  }
  if (!live) return null
  if (!user) {
    return (
      <section className="panel cta">
        <h2>{t('vacancy.guestTitle')}</h2>
        <p>{t('vacancy.guestText')}</p>
        <Link to="/login" className="btn primary wide">{t('vacancy.guestButton')}</Link>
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

function ApplyBox({ v, onApplied }) {
  const toast = useToast()
  const { t, fmt } = useI18n()
  const [letter, setLetter] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const a = v.my_application
  if (a) {
    return <>
      <h2>{t('vacancy.myApplication')}</h2>
      <p className={`app-status ${a.status}`}>{t(`vacancy.appStatus.${a.status}`)}</p>
      {a.reply && <blockquote className="reply">{a.reply}</blockquote>}
      <p className="muted small">{t('vacancy.sentOn', { date: fmt.date(a.created_at) })}</p>
    </>
  }

  const apply = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onApplied(await api(`/vacancies/${v.id}/applications`, { method: 'POST', body: { cover_letter: letter } }))
      toast(t('vacancy.applied'))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <form className="stack" onSubmit={apply}>
      <h2>{t('vacancy.applyTitle')}</h2>
      <textarea rows={4} value={letter} onChange={e => setLetter(e.target.value)} maxLength={3000}
                placeholder={t('vacancy.applyPlaceholder')} aria-label={t('vacancy.applyLabel')} />
      <button className="btn primary wide" disabled={busy}>{t(busy ? 'vacancy.applying' : 'vacancy.apply')}</button>
      <p className="muted small">{t('vacancy.applyHint')}</p>
      {error && <ErrorNote>{error}</ErrorNote>}
    </form>
  )
}

// Жалоба: второй рубеж после модели. Вакансия попадёт к модератору.
function ComplaintBox({ v, onSent }) {
  const toast = useToast()
  const { t, lang } = useI18n()
  const [open, setOpen] = useState(false)
  const [reasons, setReasons] = useState(null)
  const [reason, setReason] = useState('')
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Причины жалоб приходят с сервера — перезапрашиваем при смене языка
  useEffect(() => {
    if (open) api('/complaint-reasons').then(setReasons).catch(e => setError(e.message))
  }, [open, lang])

  if (v.my_complaint) {
    return <p className="muted small complained"><Flag size={16} />{t('vacancy.complained')}</p>
  }
  if (!open) {
    return (
      <button type="button" className="link-btn danger" onClick={() => setOpen(true)}>
        <Flag size={16} />{t('vacancy.complain')}
      </button>
    )
  }

  const send = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(`/vacancies/${v.id}/complaints`, { method: 'POST', body: { reason, comment } })
      toast(t('vacancy.complaintSent'))
      onSent()
    } catch (err) {
      setError(err.fields?.comment || err.fields?.reason || err.message)
      setBusy(false)
    }
  }
  return (
    <form className="complaint stack" onSubmit={send}>
      <fieldset>
        <legend>{t('vacancy.complaintQuestion')}</legend>
        {reasons && Object.entries(reasons).map(([key, text]) => (
          <label key={key} className="radio">
            <input type="radio" name="reason" value={key} checked={reason === key}
                   onChange={() => setReason(key)} />{text}
          </label>
        ))}
      </fieldset>
      <textarea rows={2} value={comment} onChange={e => setComment(e.target.value)} maxLength={500}
                placeholder={t(reason === 'other' ? 'vacancy.complaintOther' : 'vacancy.complaintDetails')}
                aria-label={t('vacancy.complaintDetailsLabel')} />
      <div className="row">
        <button className="btn danger" disabled={busy || !reason}>{t('vacancy.sendComplaint')}</button>
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
    </form>
  )
}

// Для модератора: открытые жалобы соискателей
function Complaints({ items }) {
  const { t, fmt } = useI18n()
  return (
    <section className="panel alert">
      <h2><Flag size={20} />{t('vacancy.complaintsTitle', { n: items.length })}</h2>
      <ul className="plain-list">
        {items.map(c => (
          <li key={c.id}><b>{c.reason_text}</b>{c.comment && ` — ${c.comment}`}
            <span className="muted small"> {fmt.date(c.created_at)}</span></li>
        ))}
      </ul>
    </section>
  )
}

// Индекс и что он означает при текущих порогах модели
function ModelDecision({ v }) {
  const { t, fmt } = useI18n()
  const { review_from: review, fake_from: fake } = v.thresholds
  const params = { n: trust(v.fake_prob), from: trust(review) }
  let text
  if (v.fake_prob < review) {
    text = t('vacancy.whyPublished', params)
  } else {
    text = t('vacancy.whyReview', params)
    if (v.fake_prob >= fake) text += ' ' + t('vacancy.whyFake', { fake: trust(fake) })
  }
  return (
    <section className="panel">
      <h2>{t('vacancy.whyTitle')}</h2>
      <p>{text} <span className="muted">{t('vacancy.whyProb', { p: fmt.prob(v.fake_prob) })}</span></p>
      <Reasons reasons={v.reasons} />
      <p className="muted small">{t('vacancy.whyNote')}</p>
    </section>
  )
}

// История: размещение → проверка моделью → решение модератора
function History({ v }) {
  const { t, fmt } = useI18n()
  const h = key => t(`vacancy.history.${key}`)
  const steps = [
    { title: h('posted'), text: `${fmt.date(v.created_at)}, ${v.employer?.name || h('employer')}` },
    {
      title: h('checked'),
      text: t(`vacancy.history.${v.flagged ? 'checkedFlagged' : 'checkedPublished'}`, { n: trust(v.fake_prob) }),
    },
  ]
  if (v.status === 'review') steps.push({ title: h('waiting'), text: h('waitingText'), state: 'pending' })
  if (v.status === 'approved') steps.push({ title: h('approved'), text: fmt.date(v.moderated_at) })
  if (v.status === 'rejected') {
    steps.push({
      title: h(v.flagged ? 'rejected' : 'takenDown'),
      text: [fmt.date(v.moderated_at), v.moderator_comment].filter(Boolean).join('. '),
      state: 'bad',
    })
  }
  return (
    <section className="panel">
      <h2>{t('vacancy.historyTitle')}</h2>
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
  const { t, tp, cat } = useI18n()
  const s = key => t(`vacancy.signals.${key}`)
  const has = s => Boolean(s && String(s).trim())
  const words = s => (s ? String(s).trim().split(/\s+/).length : 0)
  const flags = [
    [s('logo'), v.has_company_logo],
    [s('questions'), v.has_questions],
    [s('salary'), has(v.salary_range)],
    [s('profile'), has(v.company_profile)],
    [s('requirements'), has(v.requirements)],
    [s('benefits'), has(v.benefits)],
    [s('remote'), v.telecommuting],
  ]
  const category = (group, raw) => (raw ? cat(group, raw) : s('notSet'))
  const values = [
    [s('length'), tp('vacancy.signals.words', words(v.description))],
    [s('employment'), category('employment', v.employment_type)],
    [s('experience'), category('experience', v.required_experience)],
    [s('education'), category('education', v.required_education)],
  ]
  return (
    <section className="panel">
      <h2>{t('vacancy.signalsTitle')}</h2>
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
      <p className="muted small">{t('vacancy.signalsNote')}</p>
    </section>
  )
}

// Тексты вакансии. У демо-вакансий из англоязычного датасета есть перевод: показываем его,
// а оригинал — по кнопке (модель оценивает именно оригинал).
function Texts({ v }) {
  const { t } = useI18n()
  const [original, setOriginal] = useState(false)
  const translated = Boolean(v.tr?.description)
  const text = field => (original ? v[field] : shown(v, field))
  const parts = [
    [t('vacancy.text.description'), text('description')],
    [t('vacancy.text.requirements'), text('requirements')],
    [t('vacancy.text.benefits'), text('benefits')],
    [t('vacancy.text.profile'), text('company_profile')],
  ].filter(([, value]) => value)
  return (
    <section className="panel prose" lang={original ? 'en' : undefined}>
      {translated && (
        <p className="tr-note">
          <Languages size={16} aria-hidden="true" />
          <span>{t(original ? 'vacancy.originalNote' : 'vacancy.translatedNote')}</span>
          <button type="button" className="link-btn" onClick={() => setOriginal(o => !o)}>
            {t(original ? 'vacancy.showTranslation' : 'vacancy.showOriginal')}
          </button>
        </p>
      )}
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
function Applications({ vacancyId }) {
  const { t, fmt } = useI18n()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/vacancies/${vacancyId}/applications`).then(setItems).catch(e => setError(e.message))
  }, [vacancyId])

  const replace = updated => setItems(list => list.map(a => (a.id === updated.id ? updated : a)))

  return (
    <section className="panel" id="applications">
      <h2>{t('vacancy.applicationsTitle')} <span className="muted">{items?.length ?? ''}</span></h2>
      {error && <ErrorNote>{error}</ErrorNote>}
      {items?.length === 0 && <p className="muted">{t('vacancy.noApplications')}</p>}
      <ul className="apps">
        {items?.map(a => (
          <li key={a.id}>
            <span className="avatar small" aria-hidden="true">{a.seeker.name.trim()[0]}</span>
            <div className="grow">
              <b>{a.seeker.name}</b>
              <span className="muted small">{a.seeker.email}, {fmt.date(a.created_at)}</span>
              {a.cover_letter && <p>{a.cover_letter}</p>}
              {a.status === 'sent'
                ? <ReplyForm app={a} onDone={replace} />
                : <p className={`app-status ${a.status}`}>{t(`vacancy.employerStatus.${a.status}`)}: «{a.reply}»</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ReplyForm({ app, onDone }) {
  const toast = useToast()
  const { t } = useI18n()
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')

  const send = async status => {
    setError('')
    try {
      onDone(await api(`/applications/${app.id}`, { method: 'PATCH', body: { status, reply } }))
      toast(t(status === 'invited' ? 'vacancy.invited' : 'vacancy.declined'))
    } catch (e) {
      setError(e.fields?.reply || e.message)
    }
  }
  return (
    <div className="stack">
      <textarea rows={2} value={reply} onChange={e => setReply(e.target.value)} maxLength={2000}
                placeholder={t('vacancy.replyPlaceholder')} aria-label={t('vacancy.replyPlaceholder')} />
      <div className="row">
        <button className="btn primary" onClick={() => send('invited')}>{t('vacancy.invite')}</button>
        <button className="btn ghost danger" onClick={() => send('declined')}>{t('vacancy.decline')}</button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  )
}
