import { Link, NavLink, Route, Routes, useNavigate } from 'react-router'
import { RequireRole } from './auth.jsx'
import { useAuth } from './auth-context'
import Dashboard from './pages/Dashboard.jsx'
import Feed from './pages/Feed.jsx'
import Login from './pages/Login.jsx'
import Queue from './pages/Queue.jsx'
import MyApplications from './pages/MyApplications.jsx'
import MyVacancies from './pages/MyVacancies.jsx'
import NewVacancy from './pages/NewVacancy.jsx'
import Register from './pages/Register.jsx'
import VacancyPage from './pages/VacancyPage.jsx'

const ROLE_NAMES = { moderator: 'модератор', employer: 'работодатель', seeker: 'соискатель' }

function Header() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  return (
    <header className="topbar">
      <Link to="/" className="logo">Жауап</Link>
      <nav>
        <NavLink to="/" end>Вакансии</NavLink>
        {user?.role === 'moderator' && <>
          <NavLink to="/moderation" end>Сводка</NavLink>
          <NavLink to="/moderation/queue">Очередь</NavLink>
        </>}
        {user?.role === 'employer' && <>
          <NavLink to="/employer" end>Мои вакансии</NavLink>
          <NavLink to="/employer/new">Разместить</NavLink>
        </>}
        {user?.role === 'seeker' && <NavLink to="/applications">Мои отклики</NavLink>}
      </nav>
      <div className="who">
        {user ? <>
          <span>{user.name} <span className="muted">({ROLE_NAMES[user.role]})</span></span>
          <button className="btn ghost" onClick={async () => { await logout(); navigate('/') }}>
            Выйти
          </button>
        </> : <>
          <NavLink to="/login">Войти</NavLink>
          <NavLink to="/register">Регистрация</NavLink>
        </>}
      </div>
    </header>
  )
}

export default function App() {
  return (
    <>
      <Header />
      <main className="page">
        <Routes>
          <Route path="/" element={<Feed />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/vacancy/:id" element={<VacancyPage />} />
          <Route path="/employer" element={<RequireRole role="employer"><MyVacancies /></RequireRole>} />
          <Route path="/employer/new" element={<RequireRole role="employer"><NewVacancy /></RequireRole>} />
          <Route path="/applications" element={<RequireRole role="seeker"><MyApplications /></RequireRole>} />
          <Route path="/moderation" element={<RequireRole role="moderator"><Dashboard /></RequireRole>} />
          <Route path="/moderation/queue" element={<RequireRole role="moderator"><Queue /></RequireRole>} />
          <Route path="*" element={<p className="pad">Такой страницы нет. <Link to="/">К вакансиям</Link></p>} />
        </Routes>
      </main>
    </>
  )
}
