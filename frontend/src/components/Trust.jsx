// Небольшие компоненты для показа решения модели. Используются на нескольких страницах.
import { pct, prob as probText } from '../api'

// Метка уровня: «Живая» / «Нужна проверка» / «Похожа на фейк»
export function LevelBadge({ level, prob }) {
  return (
    <span className={`badge ${level.code}`}>
      {level.text}{prob !== undefined && <span className="badge-num">{probText(prob)}</span>}
    </span>
  )
}

// Шкала вероятности фейка с отметками порогов 30 % и 70 %
export function ProbBar({ prob, code }) {
  return (
    <div className="probbar" role="img" aria-label={`Вероятность фейка ${pct(prob)}`}>
      <span className={`fill ${code}`} style={{ width: `${Math.max(prob * 100, 1.5)}%` }} />
      <span className="tick" style={{ left: '30%' }} />
      <span className="tick" style={{ left: '70%' }} />
    </div>
  )
}

// «Почему модель так решила»: вклад признаков (SHAP).
// Плюс — тянет к «фейку», минус — к «живой».
export function Reasons({ reasons }) {
  if (!reasons?.length) return <p className="muted">Модель не выделила заметных признаков.</p>
  const max = Math.max(...reasons.map(r => Math.abs(r.value)))
  return (
    <ul className="reasons">
      {reasons.map(r => (
        <li key={r.label}>
          <span className="label">{r.label}</span>
          <span className="track">
            <span className={`bar ${r.value > 0 ? 'to-fake' : 'to-real'}`}
                  style={{ width: `${(Math.abs(r.value) / max) * 50}%` }} />
          </span>
          <span className="hint">{r.value > 0 ? 'за фейк' : 'за живую'}</span>
        </li>
      ))}
    </ul>
  )
}
