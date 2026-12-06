import { CircleCheck, TriangleAlert } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { ToastContext } from '../toast-context'

const SHOW_MS = 3200

export default function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const next = useRef(0)

  // toast('Текст') или toast('Текст', 'error')
  const toast = useCallback((text, kind = 'ok') => {
    const id = ++next.current
    setItems(list => [...list, { id, text, kind }])
    setTimeout(() => setItems(list => list.filter(t => t.id !== id)), SHOW_MS)
  }, [])

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map(t => (
          <p key={t.id} className={`toast ${t.kind}`}>
            {t.kind === 'error' ? <TriangleAlert size={18} /> : <CircleCheck size={18} />}
            {t.text}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
