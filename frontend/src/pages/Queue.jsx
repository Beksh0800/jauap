// Очередь модерации. Модель уже отсортировала вакансии: самые подозрительные сверху,
// разбиты на группы «Похожа на фейк» и «Нужна проверка». Отдельная вкладка — жалобы
// соискателей на опубликованные вакансии (фейки, которые модель могла пропустить).
import { Flag, Inbox } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { api } from '../api'
import ModerationActions from '../components/ModerationActions.jsx'
import { Empty, ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'
import VacancyRow from '../components/VacancyRow.jsx'
import { useI18n } from '../i18n-context'

const TABS = {
  review: '/moderation?status=review',
  complaints: '/moderation/complaints',
  approved: '/moderation?status=approved',
  rejected: '/moderation?status=rejected',
}
const GROUPS = ['fake', 'review']

export default function Queue() {
  const { t, lang } = useI18n()
  const [tab, setTab] = useState(useLocation().state?.tab || 'review')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(TABS[tab]).then(setItems).catch(e => setError(e.message))
  }, [tab, lang])  // lang: уровень риска и причины жалоб приходят на языке интерфейса

  // После решения убираем вакансию из списка без перезагрузки страницы
  const remove = id => setItems(list => list.filter(v => v.id !== id))
  const actionable = tab === 'review' || tab === 'complaints'

  return (
    <>
      <Masthead title={t('queue.title')} lead={t('queue.lead')} />
      <div className="page">
        <div className="tabs" role="tablist">
          {Object.keys(TABS).map(key => (
            <button key={key} role="tab" aria-selected={tab === key}
                    onClick={() => { if (key !== tab) { setItems(null); setTab(key) } }}>
              {key === 'complaints' && <Flag size={16} />}{t(`queue.tabs.${key}`)}
              {tab === key && items && <span className="tab-count">{items.length}</span>}
            </button>
          ))}
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {!items && !error && <Skeleton />}
        {items?.length === 0 && <Empty icon={Inbox} title={t(`queue.empty.${tab}`)} />}

        {items?.length > 0 && tab === 'review' && GROUPS.map(code => {
          const group = items.filter(v => v.level.code === code)
          return group.length > 0 && (
            <section key={code} className="group">
              <h2>{t(`queue.groups.${code}`)} <span className="muted">{group.length}</span></h2>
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
  const { t, tp, fmt } = useI18n()
  return (
    <VacancyRow v={v}>
      {complaints && (
        <p className="complaint-line">
          <Flag size={15} />
          <span><b>{tp('queue.complaints', v.complaints_count)}</b>: {v.complaint_reasons.join(', ')}</span>
        </p>
      )}
      {!onDone && v.moderator_comment && <p className="muted small">«{v.moderator_comment}»</p>}
      {!onDone && v.moderated_at && <p className="muted small">{t('queue.decidedOn', { date: fmt.date(v.moderated_at) })}</p>}
      {onDone && (
        <ModerationActions vacancyId={v.id} onDone={onDone}
                           approveText={complaints ? t('queue.keep') : undefined}
                           rejectText={complaints ? t('queue.takeDown') : undefined} />
      )}
    </VacancyRow>
  )
}
