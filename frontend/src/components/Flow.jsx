// «Поток вакансий»: как модель разделила все вакансии и чем закончилась проверка человеком.
// Ширина каждой части полосы пропорциональна количеству вакансий.
import { useI18n } from '../i18n-context'

function Band({ parts, total }) {
  return (
    <div className="band">
      {parts.filter(p => p.value > 0).map(p => (
        <span key={p.key} className={`seg ${p.key}`} style={{ flexGrow: p.value }}
              title={`${p.label}: ${p.value}`}>
          {p.value / total > 0.07 && p.value}
        </span>
      ))}
    </div>
  )
}

function Legend({ parts }) {
  return (
    <ul className="legend">
      {parts.map(p => (
        <li key={p.key}><span className={`dot ${p.key}`} />{p.label}<b>{p.value}</b></li>
      ))}
    </ul>
  )
}

export default function Flow({ m }) {
  const { t, tp } = useI18n()
  const first = [
    { key: 'live', label: t('dashboard.flow.published'), value: m.auto_published },
    { key: 'review', label: t('dashboard.flow.flagged'), value: m.flagged },
  ]
  const second = [
    { key: 'fake', label: t('dashboard.flow.confirmed'), value: m.confirmed },
    { key: 'false', label: t('dashboard.flow.falseAlarm'), value: m.false_alarms },
    { key: 'pending', label: t('dashboard.flow.pending'), value: m.pending },
  ]
  return (
    <div className="flow">
      <div className="flow-row">
        <h3>{t('dashboard.flow.all')} <span className="muted">{m.checked}</span></h3>
        <Band parts={first} total={m.checked} />
        <Legend parts={first} />
      </div>
      <div className="flow-row nested">
        <h3>{t('dashboard.flow.sentToModerator')} <span className="muted">{m.flagged}</span></h3>
        <Band parts={second} total={m.flagged} />
        <Legend parts={second} />
      </div>
      {m.missed > 0 && (
        <p className="note">
          {tp('dashboard.flow.missed', m.missed)}
        </p>
      )}
    </div>
  )
}
