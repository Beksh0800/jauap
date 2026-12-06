import { Heart, LayoutDashboard, ListChecks, LogOut, Plus, Search, Send, Briefcase } from 'lucide-react'
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router'
import { RequireRole } from './auth.jsx'
import { useAuth } from './auth-context'
import { Empty } from './components/UI.jsx'
import { ROLE_NAMES } from './labels'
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
  guest: [['/', 'Вакансии', Search]],
  seeker: [['/', 'Вакансии', Search], ['/saved', 'Избранное', Heart], ['/applications', 'Мои отклики', Send]],
  employer: [['/', 'Вакансии', Search], ['/employer', 'Мои вакансии', Briefcase], ['/employer/new', 'Разместить', Plus]],
  moderator: [['/', 'Вакансии', Search], ['/moderation', 'Сводка', LayoutDashboard], ['/moderation/queue', 'Очередь', ListChecks]],
}

function Header() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  return (
    <header className="topbar">
      <div className="topbar-in">
        <Link to="/" className="logo" aria-label="Жауап — на главную">жауап</Link>
        <nav aria-label="Основное меню">
          {NAV[user?.role || 'guest'].map(([to, text, Icon]) => (
            <NavLink key={to} to={to} end><Icon size={17} />{text}</NavLink>
          ))}
        </nav>
        <div className="who">
          {user ? <>
            <span className="avatar" aria-hidden="true">{user.name.trim()[0]}</span>
            <span className="who-name">{user.name}<small>{ROLE_NAMES[user.role]}</small></span>
            <button className="icon-btn" title="Выйти" aria-label="Выйти"
                    onClick={async () => { await logout(); navigate('/') }}>
              <LogOut size={19} />
            </button>
          </> : <>
            <Link to="/login" className="btn on-brand">Войти</Link>
            <Link to="/register" className="btn gold">Регистрация</Link>
          </>}
        </div>
      </div>
    </header>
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
          <Route path="*" element={
            <div className="page"><Empty title="Такой страницы нет"><Link to="/" className="btn primary">К вакансиям</Link></Empty></div>
          } />
        </Routes>
      </main>
    </>
  )
}
