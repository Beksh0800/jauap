import { Heart, LayoutDashboard, ListChecks, LogOut, Plus, Search, Send, Briefcase } from 'lucide-react'
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router'
import { RequireRole } from './auth.jsx'
import { useAuth } from './auth-context'
import { Empty } from './components/UI.jsx'
import { LANGS } from './i18n'
import { useI18n } from './i18n-context'
import Dashboard from './pages/Dashboard.jsx'
import Feed from './pages/Feed.jsx'
import Login from './pages/Login.jsx'
import MyApplications from './pages/MyApplications.jsx'
import MyVacancies from './pages/MyVacancies.jsx'
import Queue from './pages/Queue.jsx'
import Register from './pages/Register.jsx'
import Saved from './pages/Saved.jsx'
import VacancyForm from './pages/VacancyForm.jsx'
import VacancyPage from './pages/VacancyPage.jsx'

const NAV = {
  guest: [['/', 'feed', Search]],
  seeker: [['/', 'feed', Search], ['/saved', 'saved', Heart], ['/applications', 'applications', Send]],
  employer: [['/', 'feed', Search], ['/employer', 'myVacancies', Briefcase], ['/employer/new', 'post', Plus]],
  moderator: [['/', 'feed', Search], ['/moderation', 'dashboard', LayoutDashboard], ['/moderation/queue', 'queue', ListChecks]],
}

// Переключатель РУС / ҚАЗ
function LangSwitch() {
  const { lang, setLang, t } = useI18n()
  return (
    <div className="lang-switch" role="group" aria-label={t('lang.switch')}>
      {LANGS.map(code => (
        <button key={code} type="button" aria-pressed={lang === code} lang={code}
                onClick={() => setLang(code)}>{t(`lang.${code}`)}</button>
      ))}
    </div>
  )
}

function Header() {
  const { user, logout } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()

  return (
    <header className="topbar">
      <div className="topbar-in">
        <Link to="/" className="logo" aria-label={t('nav.home')}>жауап</Link>
        <nav aria-label={t('nav.main')}>
          {NAV[user?.role || 'guest'].map(([to, key, Icon]) => (
            <NavLink key={to} to={to} end><Icon size={17} />{t(`nav.${key}`)}</NavLink>
          ))}
        </nav>
        <div className="who">
          <LangSwitch />
          {user ? <>
            <span className="avatar" aria-hidden="true">{user.name.trim()[0]}</span>
            <span className="who-name">{user.name}<small>{t(`roles.${user.role}`)}</small></span>
            <button className="icon-btn" title={t('nav.logout')} aria-label={t('nav.logout')}
                    onClick={async () => { await logout(); navigate('/') }}>
              <LogOut size={19} />
            </button>
          </> : <>
            <Link to="/login" className="btn on-brand">{t('nav.login')}</Link>
            <Link to="/register" className="btn gold">{t('nav.register')}</Link>
          </>}
        </div>
      </div>
    </header>
  )
}

function NotFound() {
  const { t } = useI18n()
  return (
    <div className="page">
      <Empty title={t('common.pageNotFound')}><Link to="/" className="btn primary">{t('common.toFeed')}</Link></Empty>
    </div>
  )
}

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Feed />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/vacancy/:id" element={<VacancyPage />} />
          <Route path="/saved" element={<RequireRole role="seeker"><Saved /></RequireRole>} />
          <Route path="/applications" element={<RequireRole role="seeker"><MyApplications /></RequireRole>} />
          <Route path="/employer" element={<RequireRole role="employer"><MyVacancies /></RequireRole>} />
          <Route path="/employer/new" element={<RequireRole role="employer"><VacancyForm /></RequireRole>} />
          <Route path="/employer/edit/:id" element={<RequireRole role="employer"><VacancyForm /></RequireRole>} />
          <Route path="/moderation" element={<RequireRole role="moderator"><Dashboard /></RequireRole>} />
          <Route path="/moderation/queue" element={<RequireRole role="moderator"><Queue /></RequireRole>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  )
}
