// Строка вакансии в списках: индекс доверия слева, суть вакансии, действия справа.
import { Banknote, Briefcase, Clock, Heart, MapPin, Wifi } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { api, place, plain, shown } from '../api'
import { useI18n } from '../i18n-context'
import { useToast } from '../toast-context'
import { TrustTile } from './Trust.jsx'

export function VacancyMeta({ v }) {
  const { t, cat, fmt } = useI18n()
  const items = [
    v.location && [MapPin, place(v.location)],
    v.employment_type && [Briefcase, cat('employment', v.employment_type)],
    v.telecommuting && [Wifi, t('common.remote')],
    v.salary_range && [Banknote, v.salary_range],
    v.created_at && [Clock, fmt.ago(v.created_at)],
  ].filter(Boolean)
  return (
    <ul className="meta">
      {items.map(([Icon, text]) => <li key={text}><Icon size={15} />{text}</li>)}
    </ul>
  )
}

export default function VacancyRow({ v, children, actions, dim = false }) {
  return (
    <li className={dim ? 'vrow dim' : 'vrow'}>
      <TrustTile prob={v.fake_prob} code={v.level.code} />
      <div className="vrow-main">
        <Link to={`/vacancy/${v.id}`} className="vrow-title">{plain(shown(v, 'title'))}</Link>
        {v.company && <span className="vrow-company">{v.company}</span>}
        <VacancyMeta v={v} />
        {children}
      </div>
      {actions && <div className="vrow-actions">{actions}</div>}
    </li>
  )
}

// Сердечко «в избранное» для соискателя
export function SaveButton({ vacancyId, saved, onChange, withText = false }) {
  const toast = useToast()
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)

  const toggle = async () => {
    setBusy(true)
    try {
      await api(`/vacancies/${vacancyId}/saved`, saved ? { method: 'DELETE' } : { method: 'PUT', body: {} })
      onChange(!saved)
      toast(t(saved ? 'save.removed' : 'save.added'))
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const text = t(saved ? 'save.saved' : 'save.add')
  return (
    <button type="button" className={`save ${saved ? 'on' : ''} ${withText ? 'with-text' : ''}`}
            onClick={toggle} disabled={busy} aria-pressed={saved}
            aria-label={withText ? undefined : text} title={text}>
      <Heart size={20} fill={saved ? 'currentColor' : 'none'} />
      {withText && text}
    </button>
  )
}
