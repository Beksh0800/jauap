// Очередь модерации. Модель уже отсортировала вакансии: самые подозрительные сверху,
// разбиты на группы «Похожа на фейк» и «Нужна проверка». Отдельная вкладка — жалобы
// соискателей на опубликованные вакансии (фейки, которые модель могла пропустить).
import { Flag, Inbox } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { api, date, plural } from '../api'
import ModerationActions from '../components/ModerationActions.jsx'
import { Empty, ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'
import VacancyRow from '../components/VacancyRow.jsx'

const TABS = [
  ['review', 'На проверке', '/moderation?status=review'],
  ['complaints', 'Жалобы', '/moderation/complaints'],
  ['approved', 'Одобренные', '/moderation?status=approved'],
  ['rejected', 'Отклонённые', '/moderation?status=rejected'],
]
const GROUPS = [
  ['fake', 'Похожа на фейк'],
  ['review', 'Нужна проверка'],
]
const EMPTY_TEXT = {
  review: 'Очередь пуста: всё, что модель отправила на проверку, разобрано.',
  complaints: 'Новых жалоб нет.',
  approved: 'Одобренных вакансий пока нет.',
  rejected: 'Отклонённых вакансий пока нет.',
}

export default function Queue() {
  const [tab, setTab] = useState(useLocation().state?.tab || 'review')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(TABS.find(t => t[0] === tab)[2]).then(setItems).catch(e => setError(e.message))
  }, [tab])

  // После решения убираем вакансию из списка без перезагрузки страницы
  const remove = id => setItems(list => list.filter(v => v.id !== id))
  const actionable = tab === 'review' || tab === 'complaints'

  return (
    <>
      <Masthead title="Очередь модерации"
                lead="Модель уже расставила вакансии по степени риска: начинайте сверху." />
      <div className="page">
        <div className="tabs" role="tablist">
          {TABS.map(([key, text]) => (
            <button key={key} role="tab" aria-selected={tab === key}
                    onClick={() => { if (key !== tab) { setItems(null); setTab(key) } }}>
              {key === 'complaints' && <Flag size={16} />}{text}
              {tab === key && items && <span className="tab-count">{items.length}</span>}
            </button>
          ))}
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {!items && !error && <Skeleton />}
        {items?.length === 0 && <Empty icon={Inbox} title={EMPTY_TEXT[tab]} />}

        {items?.length > 0 && tab === 'review' && GROUPS.map(([code, title]) => {
          const group = items.filter(v => v.level.code === code)
          return group.length > 0 && (
            <section key={code} className="group">
              <h2>{title} <span className="muted">{group.length}</span></h2>
              <ul className="sheet">
                {group.map(v => <Item key={v.id} v={v} onDone={() => remove(v.id)} />)}
              </ul>
            </section>
          )
        })}
        {items?.length > 0 && tab !== 'review' && (
          <ul className="sheet">
            {items.map(v => <Item key={v.id} v={v} complaints={tab === 'complaints'}
                                  onDone={actionable ? () => remove(v.id) : null} />)}
          </ul>
        )}
      </div>
    </>
  )
}

function Item({ v, onDone, complaints = false }) {
  return (
    <VacancyRow v={v}>
      {complaints && (
        <p className="complaint-line">
          <Flag size={15} />
          <span><b>{v.complaints_count} {plural(v.complaints_count, 'жалоба', 'жалобы', 'жалоб')}</b>: {v.complaint_reasons.join(', ')}</span>
        </p>
      )}
      {!onDone && v.moderator_comment && <p className="muted small">«{v.moderator_comment}»</p>}
      {!onDone && v.moderated_at && <p className="muted small">Решение {date(v.moderated_at)}</p>}
      {onDone && (
        <ModerationActions vacancyId={v.id} onDone={onDone}
                           approveText={complaints ? 'Оставить в ленте' : 'Одобрить'}
                           rejectText={complaints ? 'Снять с публикации…' : 'Отклонить…'} />
      )}
    </VacancyRow>
  )
}
