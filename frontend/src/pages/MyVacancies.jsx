// Кабинет работодателя: мои вакансии, их статус после проверки и отклики без ответа.
import { BriefcaseBusiness, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, plain, shown } from '../api'
import { Empty, ErrorNote, Masthead, Skeleton } from '../components/UI.jsx'
import VacancyRow from '../components/VacancyRow.jsx'
import { useI18n } from '../i18n-context'
import { useToast } from '../toast-context'

export default function MyVacancies() {
  const toast = useToast()
  const { t, lang } = useI18n()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/vacancies/mine').then(setItems).catch(e => setError(e.message))
  }, [lang])  // lang: переведённые заголовки

  const remove = async v => {
    if (!window.confirm(t('myVacancies.confirmDelete', { title: plain(shown(v, 'title')) }))) return
    try {
      await api(`/vacancies/${v.id}`, { method: 'DELETE' })
      setItems(list => list.filter(x => x.id !== v.id))
      toast(t('myVacancies.deleted'))
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const unanswered = items?.reduce((sum, v) => sum + v.unanswered, 0) ?? 0
  const live = items?.filter(v => v.status === 'published' || v.status === 'approved').length ?? 0

  return (
    <>
      <Masthead
        title={t('myVacancies.title')}
        lead={items && (items.length === 0
          ? t('myVacancies.empty')
          : t('myVacancies.summary', { total: items.length, live })
            + (unanswered ? t('myVacancies.waiting', { n: unanswered }) : ''))}
      >
        <Link to="/employer/new" className="btn gold big"><Plus size={20} />{t('myVacancies.post')}</Link>
      </Masthead>

      <div className="page">
        {unanswered > 0 && (
          <p className="banner wait">{t('myVacancies.ghostWarning')}</p>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        {!items && !error && <Skeleton />}
        {items?.length === 0 && (
          <Empty icon={BriefcaseBusiness} title={t('myVacancies.emptyTitle')}>
            <p className="muted">{t('myVacancies.emptyText')}</p>
          </Empty>
        )}
        {items?.length > 0 && (
          <ul className="sheet">
            {items.map(v => (
              <VacancyRow key={v.id} v={v} dim={v.status === 'rejected'} actions={<>
                <Link to={`/employer/edit/${v.id}`} className="icon-btn" title={t('myVacancies.edit')} aria-label={t('myVacancies.edit')}>
                  <Pencil size={18} />
                </Link>
                <button className="icon-btn danger" title={t('myVacancies.delete')} aria-label={t('myVacancies.delete')} onClick={() => remove(v)}>
                  <Trash2 size={18} />
                </button>
              </>}>
                <div className="vrow-foot">
                  <span className={`status-pill ${v.status}`}>{t(`myVacancies.status.${v.status}`)}</span>
                  <Link to={`/vacancy/${v.id}#applications`} className={v.unanswered ? 'replies need' : 'replies'}>
                    <MessageSquare size={15} />
                    {t('myVacancies.applications', { n: v.applications })}
                    {v.unanswered > 0 && t('myVacancies.unanswered', { n: v.unanswered })}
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
