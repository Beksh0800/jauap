// Кто вошёл в систему. Данные доступны любому компоненту через useAuth().
// Провайдер и защита страниц по роли — в auth.jsx.
import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

export const useAuth = () => useContext(AuthContext)

export const HOME_BY_ROLE = { moderator: '/moderation', employer: '/employer', seeker: '/' }
