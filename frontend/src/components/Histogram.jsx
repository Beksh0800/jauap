// Распределение вероятности фейка по всем вакансиям: 10 столбиков по 10 %.
// Цвет фона — зона решения модели (публикация / проверка / похожа на фейк).

export default function Histogram({ bins, reviewFrom, fakeFrom }) {
  const max = Math.max(...bins, 1)
  const zone = i => (i / 10 >= fakeFrom ? 'fake' : i / 10 >= reviewFrom ? 'review' : 'live')

  return (
    <figure className="hist">
      <div className="hist-bars">
        {bins.map((count, i) => (
          <div key={i} className={`hist-col ${zone(i)}`}
               title={`${i * 10}–${i * 10 + 10} %: ${count} вакансий`}>
            <span className="count">{count || ''}</span>
            <span className="bar" style={{ height: `${count ? Math.max((count / max) * 100, 3) : 0}%` }} />
          </div>
        ))}
      </div>
      <div className="hist-axis">
        {bins.map((_, i) => <span key={i}>{i * 10}</span>)}
      </div>
      <figcaption>
        Вероятность фейка, %. Чем меньше вакансий в середине (30–70 %), тем увереннее модель
        и тем меньше спорных случаев у модератора.
      </figcaption>
    </figure>
  )
}
