// Сводка модератора: что модель сделала сама, насколько она права на практике,
// и где нужен человек (очередь и «призрачные» вакансии).
import { Flag, Ghost, ListChecks } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, pct, plain } from '../api'
import Flow from '../components/Flow.jsx'
import Histogram from '../components/Histogram.jsx'
import { ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'
import VacancyRow from '../components/VacancyRow.jsx'
import { useToast } from '../toast-context'

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api('/moderation/dashboard').then(setData).catch(e => setError(e.message))
  }, [])
  useEffect(load, [load])

  if (error) return <div className="page"><ErrorNote>{error}</ErrorNote></div>
  if (!data) return <div className="page"><Skeleton /></div>

  const m = data.model
  const t = data.test_metrics

  return (
    <>
      <Masthead
        wide
        title={<>Модель проверила {m.checked} вакансий. {m.pending ? `Вам осталось ${m.pending}.` : 'Очередь пуста.'}</>}
        lead={`${m.auto_published} опубликованы без ручной проверки — это ${pct(m.workload_saved)} потока, который не пришлось читать. Самые подозрительные стоят в очереди первыми.`}
      >
        <div className="row wrap">
          {m.pending > 0 && <Link to="/moderation/queue" className="btn gold big"><ListChecks size={20} />Открыть очередь</Link>}
          {data.complaints > 0 && (
            <Link to="/moderation/queue" state={{ tab: 'complaints' }} className="btn on-brand big">
              <Flag size={20} />Жалобы: {data.complaints}
            </Link>
          )}
        </div>
      </Masthead>

      <div className="page grid">
        <section className="panel span-2">
          <h2>Как модель разделила поток</h2>
          <Flow m={m} />
        </section>

        <section className="panel">
          <h2>Модель на практике и на тесте</h2>
          <table className="compare">
            <thead>
              <tr><th /><th>На практике</th><th>На тестовой выборке</th></tr>
            </thead>
            <tbody>
              <tr>
                <th>Точность<small>из тревог модели — настоящие фейки</small></th>
                <td>{pct(m.precision, 1)}</td><td>{pct(t.Precision, 1)}</td>
              </tr>
              <tr>
                <th>Полнота<small>сколько фейков модель поймала</small></th>
                <td>{pct(m.recall, 1)}</td><td>{pct(t.Recall, 1)}</td>
              </tr>
            </tbody>
          </table>
          <p className="note">
            «На практике» — сравнение с решениями модератора ({m.decided} разобранных тревог
            и {m.missed} пропущенных фейков). При вероятности от{' '}
            {pct(data.thresholds.fake_from)} модератор согласился с моделью в{' '}
            {m.levels.fake.rejected} из {m.levels.fake.decided} случаев.
          </p>
        </section>

        <section className="panel">
          <h2>Распределение вероятностей</h2>
          <Histogram bins={m.histogram} reviewFrom={data.thresholds.review_from}
                     fakeFrom={data.thresholds.fake_from} />
        </section>

        <section className="panel">
          <h2>Самые подозрительные</h2>
          {data.top_suspicious.length === 0
            ? <p className="muted">Подозрительных вакансий в очереди нет.</p>
            : <ul className="sheet flat">
                {data.top_suspicious.map(v => <VacancyRow key={v.id} v={v} />)}
              </ul>}
          <Link to="/moderation/queue" className="more">Вся очередь</Link>
        </section>

        <Ghosts ghosts={data.ghosts} days={data.ghost_days} onChange={load} />
      </div>
    </>
  )
}

// «Призрачные» вакансии: на отклики не отвечают дольше N дней — нарушение правила «Жауап»
function Ghosts({ ghosts, days, onChange }) {
  const toast = useToast()
  const [busy, setBusy] = useState(null)

  const takeDown = async g => {
    if (!window.confirm(`Снять с публикации «${plain(g.title)}»?`)) return
    setBusy(g.id)
    try {
      await api(`/moderation/${g.id}`, {
        method: 'PATCH',
        body: { decision: 'rejected', comment: `Призрачная вакансия: нет ответа на отклики ${g.days} дн.` },
      })
      toast('Вакансия снята с публикации')
      onChange()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="panel">
      <h2><Ghost size={20} />Призрачные вакансии <span className="muted">{ghosts.length}</span></h2>
      <p className="muted">Опубликованы, но на отклики не отвечают дольше {days} дней.</p>
      {ghosts.length === 0
        ? <p>Все работодатели отвечают вовремя.</p>
        : <ul className="list">
            {ghosts.map(g => (
              <li key={g.id}>
                <div className="grow">
                  <Link to={`/vacancy/${g.id}`} className="item-title">{plain(g.title)}</Link>
                  <span className="muted small">{g.company}, {g.waiting} без ответа {g.days} дн.</span>
                </div>
                <button className="btn ghost danger" disabled={busy === g.id}
                        onClick={() => takeDown(g)}>
                  Снять с публикации
                </button>
              </li>
            ))}
          </ul>}
    </section>
  )
}
