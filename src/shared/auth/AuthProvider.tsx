import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { ApiError, api, getToken, setToken } from '@/shared/api/client'
import { clearAsyncCache, setCacheOwner } from '@/shared/api/hooks'
import type { ApiMe, ApiRole, ApiToken } from '@/shared/api/types'

interface AuthValue {
  user: ApiMe | null
  /** True until the stored token has been checked against the API. */
  loading: boolean
  /** Exchanges a Google ID token for a session — the only way in. `role` is
   *  used only when the token belongs to no account yet. Resolves with the
   *  whole token, so the caller can tell a brand-new account from a return
   *  visit rather than having to infer it. */
  google: (credential: string, role?: ApiRole) => Promise<ApiToken>
  /** Re-reads /auth/me — call it after an edit that changes the name or email. */
  refresh: () => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

/**
 * The last known account, kept so a reload does not have to wait on the API to
 * decide what to render.
 *
 * It is a rendering convenience and nothing more: the token is what grants
 * access, and every request is still authorised by the API. A tampered cache
 * buys a wrong-looking page for one round trip and no data.
 */
const CACHE_KEY = 'tuitionbd.me'

function readCachedUser(): ApiMe | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ApiMe
    return parsed && typeof parsed.role === 'string' ? parsed : null
  } catch {
    return null
  }
}

function writeCachedUser(me: ApiMe | null) {
  try {
    if (me) localStorage.setItem(CACHE_KEY, JSON.stringify(me))
    else localStorage.removeItem(CACHE_KEY)
  } catch {
    /* private mode — the session simply does not persist */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Seeded from cache so the layouts can render on the first paint. Without
  // this every page sat behind /auth/me before its own fetches could even
  // start, putting one full round trip in front of the real work.
  const [user, setUser] = useState<ApiMe | null>(() => {
    const me = getToken() ? readCachedUser() : null
    // Before any page renders, so the data cache knows whose stored entries
    // it may hand back on this first paint.
    setCacheOwner(me?.id ?? null)
    return me
  })
  const [loading, setLoading] = useState(() => Boolean(getToken()) && !readCachedUser())

  // A token in storage only means we *had* a session, so it is still checked
  // against the API — just not in front of everything else.
  useEffect(() => {
    let cancelled = false
    if (!getToken()) {
      setLoading(false)
      return
    }
    api<ApiMe>('/auth/me')
      .then((me) => {
        if (cancelled) return
        setCacheOwner(me.id)
        setUser(me)
        writeCachedUser(me)
      })
      .catch((err: unknown) => {
        // Only an actual rejection by the API ends the session. Treating a
        // network blip as a logout signed people out whenever their connection
        // hiccuped, which on a slow link is often.
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setToken(null)
          writeCachedUser(null)
          clearAsyncCache()
          setCacheOwner(null)
          if (!cancelled) setUser(null)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const adopt = useCallback(async (token: ApiToken): Promise<ApiToken> => {
    setToken(token.access_token)
    const me = await api<ApiMe>('/auth/me')
    setCacheOwner(me.id)
    setUser(me)
    writeCachedUser(me)
    return token
  }, [])

  const google = useCallback(
    (credential: string, role?: ApiRole) =>
      api<ApiToken>('/auth/google', {
        method: 'POST',
        body: role ? { credential, role } : { credential },
      }).then(adopt),
    [adopt],
  )

  const refresh = useCallback(async () => {
    if (!getToken()) return
    const me = await api<ApiMe>('/auth/me')
    setUser(me)
    writeCachedUser(me)
  }, [])

  const logout = useCallback(() => {
    setToken(null)
    writeCachedUser(null)
    // Pages are cached across navigation, so they have to go with the session
    // — otherwise the next person to sign in on this device sees the last
    // one's board for as long as it takes to refetch.
    clearAsyncCache()
    setCacheOwner(null)
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, loading, google, refresh, logout }),
    [user, loading, google, refresh, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
