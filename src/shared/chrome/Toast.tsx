import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Check } from '@/shared/components/Icon/Icon'
import { ToastContext } from './useToast'
import type { ShowToast, ToastTone } from './useToast'
import './Toast.css'

type Tone = ToastTone

interface Toast {
  id: number
  message: string
  tone: Tone
  leaving: boolean
}

/** How long a toast stays up. Long enough to read a sentence, not to wait on. */
const VISIBLE_MS = 3600
const LEAVE_MS = 220

/**
 * A short line confirming that something worked.
 *
 * Saving a profile, posting a tuition or sending a bid used to end with a
 * silent redirect — the reader landed somewhere else and had to infer from
 * the new page that the thing they pressed had happened. This says so, once,
 * and gets out of the way. It lives above the router, so it survives the
 * navigation that usually follows the action it confirms.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  const later = useCallback((fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer)
      fn()
    }, ms)
    timers.current.add(timer)
  }, [])

  const show = useCallback<ShowToast>(
    (message, tone = 'ok') => {
      const id = nextId.current++
      // One at a time: a second confirmation replaces the first rather than
      // stacking a column of them over the page.
      setToasts([{ id, message, tone, leaving: false }])
      later(() => {
        setToasts((all) => all.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
        later(() => setToasts((all) => all.filter((t) => t.id !== id)), LEAVE_MS)
      }, VISIBLE_MS)
    },
    [later],
  )

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <p key={t.id} className={`toast toast--${t.tone}${t.leaving ? ' is-leaving' : ''}`}>
            {t.tone === 'ok' && (
              <span className="toast__icon" aria-hidden="true">
                <Check />
              </span>
            )}
            {t.message}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
