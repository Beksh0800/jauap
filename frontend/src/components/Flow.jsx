// «Поток вакансий»: как модель разделила все вакансии и чем закончилась проверка человеком.
// Ширина каждой части полосы пропорциональна количеству вакансий.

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
  const first = [
    { key: 'live', label: 'Опубликовала сама', value: m.auto_published },
    { key: 'review', label: 'Отправила модератору', value: m.flagged },
  ]
  const second = [
    { key: 'fake', label: 'Фейк подтверждён', value: m.confirmed },
    { key: 'false', label: 'Ложная тревога', value: m.false_alarms },
    { key: 'pending', label: 'Ждут решения', value: m.pending },
  ]
  return (
    <div className="flow">
      <div className="flow-row">
        <h3>Все вакансии <span className="muted">{m.checked}</span></h3>
        <Band parts={first} total={m.checked} />
        <Legend parts={first} />
      </div>
      <div className="flow-row nested">
        <h3>Отправленные модератору <span className="muted">{m.flagged}</span></h3>
        <Band parts={second} total={m.flagged} />
        <Legend parts={second} />
      </div>
      {m.missed > 0 && (
        <p className="note">
          Ещё {m.missed} вакансии модель пропустила: они были опубликованы и сняты позже по жалобам.
        </p>
      )}
    </div>
  )
}
