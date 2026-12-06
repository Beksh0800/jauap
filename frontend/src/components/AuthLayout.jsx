// Экран входа и регистрации: слева — о чём сервис, справа — форма.
import { MessageSquareReply, ShieldCheck, UserRoundCheck } from 'lucide-react'
import { useI18n } from '../i18n-context'

const FACT_ICONS = [ShieldCheck, UserRoundCheck, MessageSquareReply]

export default function AuthLayout({ children }) {
  const { t } = useI18n()
  return (
    <div className="auth">
      <section className="auth-brand">
        <p className="auth-word">Жауап</p>
        <p className="auth-meaning">{t('auth.meaning')}</p>
        <ul className="auth-facts">
          {t('auth.facts').map((text, i) => {
            const Icon = FACT_ICONS[i]
            return <li key={text}><Icon size={22} />{text}</li>
          })}
        </ul>
      </section>
      <section className="auth-form">{children}</section>
    </div>
  )
}
