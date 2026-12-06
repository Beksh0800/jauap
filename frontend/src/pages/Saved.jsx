// Избранное соискателя. Вакансии, которые успели снять с публикации, остаются в списке
// приглушёнными: человек видит, что вакансия исчезла, а не теряет её молча.
import { Heart } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import { Empty, ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'
import VacancyRow, { SaveButton } from '../components/VacancyRow.jsx'
import { useI18n } from '../i18n-context'

const LIVE = ['published', 'approved']

export default function Saved() {
  const { t, lang } = useI18n()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/saved').then(setItems).catch(e => setError(e.message))
  }, [lang])  // lang: переведённые заголовки

  return (
    <>
      <Masthead
        title={t('saved.title')}
        lead={items && (items.length === 0 ? t('saved.empty') : t('saved.summary', { n: items.length }))}
      />
      <div className="page">
        {error && <ErrorNote>{error}</ErrorNote>}
        {!items && !error && <Skeleton />}
        {items?.length === 0 && (
          <Empty icon={Heart} title={t('saved.emptyTitle')}>
            <Link to="/" className="btn primary">{t('saved.browse')}</Link>
          </Empty>
        )}
        {items?.length > 0 && (
          <ul className="sheet">
            {items.map(v => {
              const live = LIVE.includes(v.status)
              return (
                <VacancyRow key={v.id} v={v} dim={!live}
                            actions={<SaveButton vacancyId={v.id} saved
                                                 onChange={() => setItems(list => list.filter(x => x.id !== v.id))} />}>
                  {!live && <span className="status-pill rejected">{t('saved.takenDown')}</span>}
                </VacancyRow>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}
