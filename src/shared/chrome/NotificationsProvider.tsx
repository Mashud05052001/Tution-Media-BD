/**
 * The bell's data, fetched once per signed-in session.
 *
 * Three places want it — the top bar's dropdown, the bottom bar's badges on a
 * phone, and the Updates feed — and before this they each fetched it, each on
 * their own timer. That was three identical requests a minute against an API
 * with a rate limit, to answer one question.
 *
 * It lives in a provider rather than a hook for exactly that reason: a hook
 * would still be one fetch per caller.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react'

import { api } from '@/shared/api/client'
import { useAsync, usePoll } from '@/shared/api/hooks'
import { useAuth } from '@/shared/auth/AuthProvider'
import type { ApiNotification, ApiUnreadCount } from '@/shared/api/types'

/** How often the bell looks again, while the tab is in front. */
const POLL_MS = 45_000

interface Chrome {
  notifications: ApiNotification[]
  loading: boolean
  /** Unread bell rows — what the badge counts. */
  unread: number
  /** Unread chat messages — the badge on Messages. */
  unreadMessages: number
  /**
   * The newest notification's id, or 0 before any have loaded.
   *
   * Changes exactly when something new has happened to this account, which
   * makes it the cheapest "your screen may be stale" signal available — the
   * bell is already asking the question every 45 seconds, so a page can ride
   * on its answer instead of starting a timer of its own. See
   * `useRefreshOnNotification`.
   */
  latestId: number
  /** Mark one row read, locally first; safe to call on an already-read row. */
  markRead: (id: number) => void
  markAllRead: () => Promise<void>
  reload: () => void
}

const Ctx = createContext<Chrome | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const signedIn = Boolean(user)

  const loadNotes = useCallback(
    (signal: AbortSignal) => api<ApiNotification[]>('/notifications', { signal }),
    [],
  )
  const notes = useAsync(loadNotes, { enabled: signedIn, key: 'notifications' })
  // Pulled out because every callback below depends on these and not on the
  // whole object, which is new on each render.
  const { reload: reloadNotes, mutate: mutateNotes, loading } = notes

  const loadUnread = useCallback(
    (signal: AbortSignal) => api<ApiUnreadCount>('/chat/unread', { signal }),
    [],
  )
  const chat = useAsync(loadUnread, { enabled: signedIn, key: 'chat:unread' })
  const { reload: reloadChat } = chat

  const reload = useCallback(() => {
    reloadNotes()
    reloadChat()
  }, [reloadNotes, reloadChat])

  usePoll(reload, POLL_MS, signedIn)

  const notifications = useMemo(() => notes.data ?? [], [notes.data])

  const markRead = useCallback(
    (id: number) => {
      const now = new Date().toISOString()
      let changed = false
      mutateNotes((current) =>
        (current ?? []).map((n) => {
          if (n.id !== id || n.read_at) return n
          changed = true
          return { ...n, read_at: now }
        }),
      )
      if (!changed) return
      // Not awaited: the reader is already moving on, and the next load
      // corrects it if this fails.
      api(`/notifications/${id}/read`, { method: 'POST' }).catch(() => {})
    },
    [mutateNotes],
  )

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString()
    mutateNotes((current) => (current ?? []).map((n) => (n.read_at ? n : { ...n, read_at: now })))
    try {
      await api('/notifications/read', { method: 'POST' })
    } catch (err) {
      reloadNotes()
      console.error('[notifications] could not mark all read', err)
    }
  }, [mutateNotes, reloadNotes])

  const value = useMemo<Chrome>(
    () => ({
      notifications,
      loading,
      unread: notifications.filter((n) => !n.read_at).length,
      unreadMessages: chat.data?.unread ?? 0,
      // The API returns newest first, so the head is the newest. Marking rows
      // read does not change any id, so reading the bell never looks like
      // news and never triggers a refresh.
      latestId: notifications[0]?.id ?? 0,
      markRead,
      markAllRead,
      reload,
    }),
    [notifications, loading, chat.data, markRead, markAllRead, reload],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/**
 * Falls back to an inert value outside a provider, so a component that lands
 * on a page without the app chrome renders rather than throwing.
 */
export function useNotifications(): Chrome {
  return (
    useContext(Ctx) ?? {
      notifications: [],
      loading: false,
      unread: 0,
      unreadMessages: 0,
      latestId: 0,
      markRead: () => {},
      markAllRead: async () => {},
      reload: () => {},
    }
  )
}

/**
 * Re-run `reload` whenever something new happens to this account.
 *
 * Accepting or declining a bid is the other party's doing, so the screen it
 * changes has no way to know on its own. The bell already polls for exactly
 * that, and before this it was the only thing that noticed: the badge would
 * say a bid had been accepted while the list underneath still showed it
 * pending — for up to a minute on My Bids, and indefinitely on the board,
 * which polled nothing at all.
 *
 * Riding on the bell's poll rather than adding another one means one request
 * a minute keeps the badge and the screen under it in agreement, instead of
 * two requests that disagree with each other.
 *
 * `reload` must be stable — `useAsync` returns one that is.
 */
export function useRefreshOnNotification(reload: () => void) {
  const { latestId } = useNotifications()
  // Null until the first real reading. Without that distinction the jump from
  // 0 to the first loaded id would read as news and refetch data that had
  // just been fetched.
  const seen = useRef<number | null>(null)

  useEffect(() => {
    if (latestId === 0) return
    if (seen.current === null) {
      seen.current = latestId
      return
    }
    if (latestId === seen.current) return
    seen.current = latestId
    reload()
  }, [latestId, reload])
}
