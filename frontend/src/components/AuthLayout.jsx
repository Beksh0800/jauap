// Экран входа и регистрации: слева — о чём сервис, справа — форма.
import { MessageSquareReply, ShieldCheck, UserRoundCheck } from 'lucide-react'

const FACTS = [
  [ShieldCheck, 'Каждую вакансию проверяет модель XGBoost и ставит ей индекс доверия.'],
  [UserRoundCheck, 'Подозрительные вакансии не попадают в ленту, пока их не посмотрит модератор.'],
  [MessageSquareReply, 'Работодатель обязан ответить на каждый отклик — без тишины.'],
]

export default function AuthLayout({ children }) {
  return (
    <div className="auth">
      <section className="auth-brand">
        <p className="auth-word">Жауап</p>
        <p className="auth-meaning">по-казахски — «ответ»</p>
        <ul className="auth-facts">
          {FACTS.map(([Icon, text]) => <li key={text}><Icon size={22} />{text}</li>)}
        </ul>
      </section>
      <section className="auth-form">{children}</section>
    </div>
  )
}
