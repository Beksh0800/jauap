// Индекс доверия — главный визуальный элемент «Жауап». Используется на всех страницах.
// Индекс = 100 − вероятность фейка в процентах; цвет — зона решения модели
// (live — публикуется сразу, review — нужна проверка, fake — похожа на фейк).
import { ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { prob as probText, trust } from '../api'

const LEVEL_ICONS = { live: ShieldCheck, review: ShieldAlert, fake: ShieldX }

// Шкала из 10 делений: сколько делений закрашено, столько десятков в индексе
export function TrustMeter({ prob, code }) {
  const filled = Math.ceil(trust(prob) / 10)
  return (
    <span className={`meter ${code}`} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => <span key={i} className={i < filled ? 'on' : ''} />)}
    </span>
  )
}

// Компактная плитка для строк списков: число и шкала
export function TrustTile({ prob, code }) {
  return (
    <div className={`trust-tile ${code}`} title={`Вероятность фейка: ${probText(prob)}`}>
      <span className="trust-num" aria-label={`Индекс доверия ${trust(prob)} из 100`}>{trust(prob)}</span>
      <TrustMeter prob={prob} code={code} />
    </div>
  )
}

// Метка уровня с иконкой: «Живая» / «Нужна проверка» / «Похожа на фейк»
export function LevelBadge({ level }) {
  const Icon = LEVEL_ICONS[level.code]
  return (
    <span className={`badge ${level.code}`}>
      <Icon size={15} strokeWidth={2.25} />{level.text}
    </span>
  )
}

// Большой индекс на странице вакансии. Число один раз «набегает» при открытии —
// единственная анимация на странице, она привлекает внимание к решению модели.
export function TrustHero({ prob, level }) {
  const target = trust(prob)
  const shown = useCountUp(target)
  return (
    <div className={`trust-hero ${level.code}`}>
      <span className="trust-hero-num" aria-hidden="true">{shown}</span>
      <div className="trust-hero-side">
        <span className="trust-hero-label">индекс доверия из 100</span>
        <TrustMeter prob={prob} code={level.code} />
        <LevelBadge level={level} />
      </div>
      <span className="visually-hidden">Индекс доверия {target} из 100, {level.text}</span>
    </div>
  )
}

function useCountUp(target, ms = 900) {
  const reduced = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [value, setValue] = useState(reduced ? target : 0)
  useEffect(() => {
    if (reduced) return undefined
    let frame
    const start = performance.now()
    const step = now => {
      const t = Math.min((now - start) / ms, 1)
      setValue(Math.round(target * (1 - (1 - t) ** 3)))  // замедление к концу
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, ms, reduced])
  return reduced ? target : value
}

// «Почему модель так решила»: вклад признаков (SHAP). Полоса вправо тянет к «фейку»,
// влево — к «живой»; длина — сила влияния.
export function Reasons({ reasons, compact = false }) {
  if (!reasons?.length) return <p className="muted">Модель не выделила заметных признаков.</p>
  const max = Math.max(...reasons.map(r => Math.abs(r.value)))
  return (
    <>
      {!compact && (
        <div className="reasons-axis" aria-hidden="true">
          <span />
          <span className="axis"><span className="to-real">к «живой»</span><span className="to-fake">к «фейку»</span></span>
        </div>
      )}
      <ul className={compact ? 'reasons compact' : 'reasons'}>
        {reasons.map(r => (
          <li key={r.label}>
            <span className="reason-label">{r.label}</span>
            <span className="track">
              <span className={`bar ${r.value > 0 ? 'to-fake' : 'to-real'}`}
                    style={{ width: `${(Math.abs(r.value) / max) * 50}%` }} />
            </span>
            <span className="visually-hidden">{r.value > 0 ? 'за фейк' : 'за живую'}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
