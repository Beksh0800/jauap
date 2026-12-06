// Сводка модератора: что модель сделала сама, насколько она права на практике,
// и где нужен человек (очередь и «призрачные» вакансии).
import { Flag, Ghost, ListChecks } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, plain } from '../api'
import Flow from '../components/Flow.jsx'
import Histogram from '../components/Histogram.jsx'
import { ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'
import VacancyRow from '../components/VacancyRow.jsx'
import { useI18n } from '../i18n-context'
import { useToast } from '../toast-context'

export default function Dashboard() {
  const { t, tp, fmt, lang } = useI18n()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api('/moderation/dashboard').then(setData).catch(e => setError(e.message))
  }, [])
  useEffect(load, [load, lang])  // lang: переведённые заголовки

  if (error) return <div className="page"><ErrorNote>{error}</ErrorNote></div>
  if (!data) return <div className="page"><Skeleton /></div>

  const m = data.model
  const test = data.test_metrics
  const { pct } = fmt

  return (
    <>
      <Masthead
        wide
        title={tp('dashboard.title', m.checked) + (m.pending ? t('dashboard.left', { n: m.pending }) : t('dashboard.queueEmpty'))}
        lead={t('dashboard.lead', { auto: m.auto_published, share: pct(m.workload_saved) })}
      >
        <div className="row wrap">
          {m.pending > 0 && <Link to="/moderation/queue" className="btn gold big"><ListChecks size={20} />{t('dashboard.openQueue')}</Link>}
          {data.complaints > 0 && (
            <Link to="/moderation/queue" state={{ tab: 'complaints' }} className="btn on-brand big">
              <Flag size={20} />{t('dashboard.complaints', { n: data.complaints })}
            </Link>
          )}
        </div>
      </Masthead>

      <div className="page grid">
        <section className="panel span-2">
          <h2>{t('dashboard.flowTitle')}</h2>
          <Flow m={m} />
        </section>

        <section className="panel">
          <h2>{t('dashboard.compareTitle')}</h2>
          <table className="compare">
            <thead>
              <tr><th /><th>{t('dashboard.practice')}</th><th>{t('dashboard.test')}</th></tr>
            </thead>
            <tbody>
              <tr>
                <th>{t('dashboard.precision')}<small>{t('dashboard.precisionHint')}</small></th>
                <td>{pct(m.precision, 1)}</td><td>{pct(test.Precision, 1)}</td>
              </tr>
              <tr>
                <th>{t('dashboard.recall')}<small>{t('dashboard.recallHint')}</small></th>
                <td>{pct(m.recall, 1)}</td><td>{pct(test.Recall, 1)}</td>
              </tr>
            </tbody>
          </table>
          <p className="note">
            {t('dashboard.compareNote', {
              decided: m.decided, missed: m.missed, from: pct(data.thresholds.fake_from),
              agreed: m.levels.fake.rejected, total: m.levels.fake.decided,
            })}
          </p>
        </section>

        <section className="panel">
          <h2>{t('dashboard.histTitle')}</h2>
          <Histogram bins={m.histogram} reviewFrom={data.thresholds.review_from}
                     fakeFrom={data.thresholds.fake_from} />
        </section>

        <section className="panel">
          <h2>{t('dashboard.suspiciousTitle')}</h2>
          {data.top_suspicious.length === 0
            ? <p className="muted">{t('dashboard.noSuspicious')}</p>
            : <ul className="sheet flat">
                {data.top_suspicious.map(v => <VacancyRow key={v.id} v={v} />)}
              </ul>}
          <Link to="/moderation/queue" className="more">{t('dashboard.wholeQueue')}</Link>
        </section>

        <Ghosts ghosts={data.ghosts} days={data.ghost_days} onChange={load} />
      </div>
    </>
  )
}

// «Призрачные» вакансии: на отклики не отвечают дольше N дней — нарушение правила «Жауап»
function Ghosts({ ghosts, days, onChange }) {
  const toast = useToast()
  const { t } = useI18n()
  const [busy, setBusy] = useState(null)

  const takeDown = async g => {
    if (!window.confirm(t('dashboard.confirmTakeDown', { title: plain(g.title) }))) return
    setBusy(g.id)
    try {
      await api(`/moderation/${g.id}`, {
        method: 'PATCH',
        body: { decision: 'rejected', comment: t('dashboard.ghostComment', { days: g.days }) },
      })
      toast(t('dashboard.takenDown'))
      onChange()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="panel">
      <h2><Ghost size={20} />{t('dashboard.ghostsTitle')} <span className="muted">{ghosts.length}</span></h2>
      <p className="muted">{t('dashboard.ghostsLead', { days })}</p>
      {ghosts.length === 0
        ? <p>{t('dashboard.noGhosts')}</p>
        : <ul className="list">
            {ghosts.map(g => (
              <li key={g.id}>
                <div className="grow">
                  <Link to={`/vacancy/${g.id}`} className="item-title">{plain(g.title)}</Link>
                  <span className="muted small">{t('dashboard.ghostLine', { company: g.company, n: g.waiting, days: g.days })}</span>
                </div>
                <button className="btn ghost danger" disabled={busy === g.id}
                        onClick={() => takeDown(g)}>
                  {t('dashboard.takeDown')}
                </button>
              </li>
            ))}
          </ul>}
    </section>
  )
}
