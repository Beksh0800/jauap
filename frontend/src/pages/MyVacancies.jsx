// Кабинет работодателя: мои вакансии, их статус после проверки и отклики без ответа.
import { BriefcaseBusiness, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, plain } from '../api'
import { Empty, ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'
import VacancyRow from '../components/VacancyRow.jsx'
import { useToast } from '../toast-context'

const STATUS = {
  published: 'Опубликована',
  approved: 'Опубликована после проверки',
  review: 'На проверке у модератора',
  rejected: 'Отклонена модератором',
}

export default function MyVacancies() {
  const toast = useToast()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/vacancies/mine').then(setItems).catch(e => setError(e.message))
  }, [])

  const remove = async v => {
    if (!window.confirm(`Удалить вакансию «${plain(v.title)}»? Отклики на неё тоже удалятся.`)) return
    try {
      await api(`/vacancies/${v.id}`, { method: 'DELETE' })
      setItems(list => list.filter(x => x.id !== v.id))
      toast('Вакансия удалена')
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const unanswered = items?.reduce((sum, v) => sum + v.unanswered, 0) ?? 0
  const live = items?.filter(v => v.status === 'published' || v.status === 'approved').length ?? 0

  return (
    <>
      <Masthead
        title="Мои вакансии"
        lead={items && (items.length === 0
          ? 'Вы ещё не разместили ни одной вакансии.'
          : `Всего ${items.length}, в ленте ${live}.${unanswered ? ` Кандидаты ждут ответа: ${unanswered}.` : ''}`)}
      >
        <Link to="/employer/new" className="btn gold big"><Plus size={20} />Разместить вакансию</Link>
      </Masthead>

      <div className="page">
        {unanswered > 0 && (
          <p className="banner wait">
            В «Жауап» на каждый отклик нужно ответить. Если не отвечать больше 7 дней,
            модератор может снять вакансию как «призрачную».
          </p>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        {!items && !error && <Skeleton />}
        {items?.length === 0 && (
          <Empty icon={BriefcaseBusiness} title="Здесь появятся ваши вакансии">
            <p className="muted">Модель проверит вакансию прямо при заполнении формы.</p>
          </Empty>
        )}
        {items?.length > 0 && (
          <ul className="sheet">
            {items.map(v => (
              <VacancyRow key={v.id} v={v} dim={v.status === 'rejected'} actions={<>
                <Link to={`/employer/edit/${v.id}`} className="icon-btn" title="Изменить" aria-label="Изменить">
                  <Pencil size={18} />
                </Link>
                <button className="icon-btn danger" title="Удалить" aria-label="Удалить" onClick={() => remove(v)}>
                  <Trash2 size={18} />
                </button>
              </>}>
                <div className="vrow-foot">
                  <span className={`status-pill ${v.status}`}>{STATUS[v.status]}</span>
                  <Link to={`/vacancy/${v.id}#applications`} className={v.unanswered ? 'replies need' : 'replies'}>
                    <MessageSquare size={15} />
                    Откликов: {v.applications}{v.unanswered > 0 && `, без ответа: ${v.unanswered}`}
                  </Link>
                </div>
              </VacancyRow>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
