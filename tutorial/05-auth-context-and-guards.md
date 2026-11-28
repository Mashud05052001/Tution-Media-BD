# 5 — Context: how "who is signed in" reaches every component

> Files: `src/shared/auth/AuthProvider.tsx`, `src/main.tsx`,
> both layout files, `src/shared/components/TopBar/TopBar.tsx`

Chapter 2 said props flow one way: parent → child. That is fine for a card
inside a list. It is terrible for the signed-in user, which is needed by the top
bar, both layouts, the messages page, the notifications provider and more — all
at different depths of the tree.

The naive fix is **prop drilling**: pass `user` from `App` down through every
intermediate component that doesn't care about it. Context exists so you don't.

---

## 5.1 The three parts of Context

```tsx
// 1. Create the channel
const AuthContext = createContext<AuthValue | null>(null)

// 2. Broadcast a value into it
<AuthContext.Provider value={value}>{children}</AuthContext.Provider>

// 3. Read it, from any depth
const value = useContext(AuthContext)
```

Think of it as a radio station. The Provider transmits; any component inside it
tunes in, however deeply nested, with no wires in between.

---

## 5.2 The whole file

`src/shared/auth/AuthProvider.tsx`:

```tsx
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { ApiError, api, getToken, setToken } from '@/shared/api/client'
import { clearAsyncCache } from '@/shared/api/hooks'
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
  const [user, setUser] = useState<ApiMe | null>(() =>
    getToken() ? readCachedUser() : null,
  )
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
```

---

## 5.3 `children` — a component that wraps other components

```tsx
export function AuthProvider({ children }: { children: ReactNode }) {
```

`children` is a special prop: it's whatever you put *between* the opening and
closing tags.

```tsx
<AuthProvider>
  <App />          {/* ← this is `children` */}
</AuthProvider>
```

`ReactNode` is the type for "anything React can render": an element, a string, a
number, an array of those, `null`. Importing it with `import type` keeps it out
of the compiled output.

This is how every wrapper component in the app is built — `NotificationsProvider`
takes `{ children }` too, and so does the `BidRow` helper in `MyBids.tsx`:

```tsx
function BidRow({ bid, post, children }: { bid: ApiBid; post: ApiTuition; children: React.ReactNode }) {
```

There, `children` is the per-tab content slotted into a shared row shell —
which is a plain-React version of the same idea as `<Outlet />`.

---

## 5.4 Lazy initial state — the `() =>` in `useState`

```tsx
const [user, setUser] = useState<ApiMe | null>(() =>
  getToken() ? readCachedUser() : null,
)
const [loading, setLoading] = useState(() => Boolean(getToken()) && !readCachedUser())
```

Compare:

```tsx
useState(readCachedUser())      // calls readCachedUser on EVERY render
useState(() => readCachedUser()) // calls it ONLY on the first render
```

In the first form the argument is evaluated every time the component runs, even
though React throws the result away after the first. `readCachedUser` touches
`localStorage` and runs `JSON.parse`, so that would be real, pointless work on
every render.

The second form is **lazy initial state**: React only calls the function when it
actually needs an initial value. Use it whenever computing the initial value is
more than trivial.

`HiredBanner.tsx` uses the terser version of the same thing:

```tsx
const [dismissed, setDismissed] = useState<number[]>(readDismissed)
```

Passing the function **by name** (no parentheses) — React calls it once. Note
this only works because `readDismissed` takes no arguments.

### Why seed from cache at all?

The comment says it:

> Seeded from cache so the layouts can render on the first paint. Without this
> every page sat behind `/auth/me` before its own fetches could even start,
> putting one full round trip in front of the real work.

Without the cache, startup goes: blank → wait 200ms for `/auth/me` → *now* the
layout renders → *now* the page mounts → *now* it starts fetching its own data →
wait another 200ms. Two round trips in series, 400ms of nothing.

With the cache: the layout renders immediately, the page mounts immediately, its
data fetch and the `/auth/me` check happen **in parallel**.

### Is caching the user in `localStorage` a security problem?

No, and the comment explains precisely why:

> It is a rendering convenience and nothing more: the token is what grants
> access, and every request is still authorised by the API. A tampered cache
> buys a wrong-looking page for one round trip and no data.

Edit `tuitionbd.me` in DevTools to say `"role": "tutor"` and you will briefly see
the tutor layout. Then every request it makes carries your real token, the
backend's `current_tutor` dependency says `403 Tutors only`, and `/auth/me`
returns the truth and corrects the UI.

You got a wrong-looking shell. You got zero data. That's the test for whether
client-side state is safe to trust: **what does a liar actually gain?**

---

## 5.5 The startup effect

```tsx
useEffect(() => {
  let cancelled = false
  if (!getToken()) {
    setLoading(false)
    return
  }
  api<ApiMe>('/auth/me')
    .then((me) => {
      if (cancelled) return
      setUser(me)
      writeCachedUser(me)
    })
    .catch((err: unknown) => {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setToken(null)
        writeCachedUser(null)
        clearAsyncCache()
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
```

`[]` — runs once, after the provider first mounts. Since the provider is in
`main.tsx` and never unmounts, that is "once per page load".

Same `cancelled` closure flag as `GoogleButton`, same reason.

### The `catch` is the interesting part

A naive implementation would be:

```tsx
.catch(() => {
  setToken(null)
  setUser(null)   // ✗ signs people out on any failure
})
```

The comment says what went wrong with that:

> Only an actual rejection by the API ends the session. Treating a network blip
> as a logout signed people out whenever their connection hiccuped, which on a
> slow link is often.

So it distinguishes:

```tsx
if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
```

| Failure | `status` | Action |
|---|---|---|
| Server says the token is invalid/expired | 401 | Sign out — the token is genuinely dead. |
| Server says you're forbidden | 403 | Sign out. |
| Request never arrived (offline, DNS, CORS) | `0` | **Do nothing.** Keep the cached session. |
| Server error | 500 | Do nothing. Not the user's fault. |

That `status: 0` case comes from `client.ts`, which throws `new ApiError(0, ...)`
when `fetch` itself rejects. Chapter 6.

`instanceof ApiError` is a **runtime** check — unlike TypeScript's types, which
are gone by then. It narrows `err` from `unknown` to `ApiError`, which is what
makes `err.status` legal on the next line.

When sign-out does happen, three things are cleared together:

```tsx
setToken(null)        // the credential
writeCachedUser(null) // the cached identity
clearAsyncCache()     // every cached API page — see chapter 7
```

### `.finally()`

Runs on both paths. `loading` goes false whether the check passed or failed,
because either way the check is *over* — and the layouts are blocked on
`loading`, so forgetting this would freeze the app on a blank screen.

---

## 5.6 The three actions

### `adopt` — shared by login (and any future sign-in path)

```tsx
const adopt = useCallback(async (token: ApiToken): Promise<ApiToken> => {
  setToken(token.access_token)
  const me = await api<ApiMe>('/auth/me')
  setUser(me)
  writeCachedUser(me)
  return token
}, [])
```

Covered in chapter 4. `[]` as deps because it closes over nothing that changes —
`setToken`, `api` and `writeCachedUser` are module-level imports, and `setUser`
is a state setter, which React guarantees is stable forever.

> **Worth memorising:** state setters from `useState` never change identity. You
> never need to list `setUser` in a dependency array.

### `refresh` — re-read the user after an edit

```tsx
const refresh = useCallback(async () => {
  if (!getToken()) return
  const me = await api<ApiMe>('/auth/me')
  setUser(me)
  writeCachedUser(me)
}, [])
```

Called after a profile edit changes the name or phone, so the top bar's initials
and number update without a reload.

### `logout`

```tsx
const logout = useCallback(() => {
  setToken(null)
  writeCachedUser(null)
  // Pages are cached across navigation, so they have to go with the session
  // — otherwise the next person to sign in on this device sees the last
  // one's board for as long as it takes to refetch.
  clearAsyncCache()
  setUser(null)
}, [])
```

That comment describes a real bug class. `useAsync` keeps a module-level cache
of fetched pages so revisiting a screen is instant (chapter 7). On a shared
computer — which, for this app, is common — the next person would momentarily
see the previous person's tuitions. Clearing the cache on logout is not
optional.

Used by `TopBar`:

```tsx
<button
  type="button"
  className="tbar__menuItem tbar__menuItem--danger"
  onClick={() => {
    logout()
    navigate('/login', { replace: true })
  }}
>
  <LogOut className="tbar__menuIcon" />
  Log out
</button>
```

Strictly, `logout()` alone would be enough — `setUser(null)` re-renders
`TutorLayout`, which then returns `<Navigate to="/login" replace />`. The
explicit `navigate` makes the intent obvious instead of relying on that chain.

---

## 5.7 `useMemo` — and why the Provider's value needs it

```tsx
const value = useMemo(
  () => ({ user, loading, google, refresh, logout }),
  [user, loading, google, refresh, logout],
)

return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
```

Without `useMemo`:

```tsx
const value = { user, loading, google, refresh, logout }   // new object every render
```

Every render creates a **new object**, even when every field inside is
identical. React Context compares the `value` prop by reference (`Object.is`).
A new object means "changed", which means **every component calling `useAuth()`
re-renders** — the top bar, both layouts, the notifications provider, the
messages page.

`useMemo(fn, deps)` caches the result: it re-runs `fn` only when one of `deps`
changes. Since `user` and `loading` are state and `google`/`refresh`/`logout`
are `useCallback`-stabilised, the object's identity only changes when something
real did.

> **The general rule:** if you pass an object, array or function as a Context
> value or as a prop to a memoised component, stabilise it — `useMemo` for
> values, `useCallback` for functions. Otherwise you silently re-render the
> world.

This is also why `google`, `refresh` and `logout` are wrapped in `useCallback`
at all. It isn't micro-optimisation; without it the `useMemo` would be useless,
because its dependency array would see three fresh functions every render.

### `useMemo` vs `useCallback`

```tsx
useMemo(() => computeSomething(), [deps])   // caches the RESULT
useCallback(fn, [deps])                     // caches the FUNCTION
```

They are the same mechanism. `useCallback(fn, d)` is literally
`useMemo(() => fn, d)`.

**Do not reach for them by default.** React is fast; most derived values should
just be recalculated (chapter 2). Use them when:

1. The value goes into a dependency array (`useAsync`'s `fetcher`, `usePoll`'s
   callback, another `useMemo`).
2. It's a Context value.
3. The computation is genuinely heavy.

Your codebase uses them for reason (1) almost everywhere:

```tsx
// FindTuitions.tsx — `loadBoard` is a dependency of useAsync's effect
const loadBoard = useCallback(
  (signal: AbortSignal) => api<ApiTuition[]>('/tuitions', { ... }),
  [areas, curricula, timeOfDay, minBudget, q, sort],
)
```

`hooks.ts` even documents the contract:

```
`fetcher` receives an AbortSignal and must be stable — wrap it in useCallback
at the call site, or the effect re-runs on every render.
```

An un-memoised `loadBoard` would be a new function every render → `useAsync`'s
effect sees a changed dependency → fetch → `setData` → re-render → new function
→ fetch… an infinite request loop. This is the single most common React
performance bug, and the reason `useCallback` is everywhere in this app.

---

## 5.8 `useAuth` — a custom hook

```tsx
export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
```

A **custom hook** is just a function that starts with `use` and calls other
hooks. No special syntax. Three things this one buys:

1. **Consumers never import `AuthContext`.** They import `useAuth`. The context
   object stays private to the module, so the shape can change without touching
   call sites.
2. **The null check lives in one place.** `createContext<AuthValue | null>(null)`
   means the type is `AuthValue | null`, so without this every caller would need
   `user?.role`. After the `if`, TypeScript narrows it to `AuthValue` and the
   return type is clean.
3. **A useful error instead of a confusing one.** Render a component outside the
   provider and you get "useAuth must be used inside `<AuthProvider>`" rather
   than "Cannot read properties of null".

Used like this, everywhere:

```tsx
const { user, loading } = useAuth()          // TutorLayout
const { google } = useAuth()                 // Login
const { user, logout } = useAuth()           // TopBar
const { user } = useAuth()                   // Messages, NotificationsProvider
```

That's **destructuring** again — take only the fields you need out of the
returned object.

### The opposite choice, for comparison

`useNotifications` in `NotificationsProvider.tsx` deliberately does *not* throw:

```tsx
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
      markRead: () => {},
      markAllRead: async () => {},
      reload: () => {},
    }
  )
}
```

Both are valid, and the difference is about consequences. Without an auth
provider, nothing works — fail loudly. Without a notifications provider, a
badge is missing — degrade quietly. `Messages` is the component that makes this
concrete: it's a shared page, and a future route outside the layouts would
otherwise crash on a missing bell.

---

## 5.9 Provider placement

```tsx
// main.tsx
<BrowserRouter>
  <AuthProvider>      ← outside App: every route, including /login, can read it
    <App />
  </AuthProvider>
</BrowserRouter>
```

```tsx
// TutorLayout.tsx
<NotificationsProvider>   ← inside the layout: only signed-in pages need it
  <TopBar ... />
  <Suspense><Outlet /></Suspense>
  <BottomNav role="tutor" />
</NotificationsProvider>
```

The placement encodes a decision each time:

- `AuthProvider` is at the root because `/login` itself needs `google()`, and
  because there must be exactly one source of truth about the session.
- `NotificationsProvider` is inside each layout because it **polls the API every
  45 seconds**. Mounting it on the landing page would poll for a signed-out
  visitor forever. Mounting it per layout also means it unmounts — and stops
  polling — the moment someone signs out.

The provider's own file explains the other half of the choice:

```
Three places want it — the top bar's dropdown, the bottom bar's badges on a
phone, and the Updates feed — and before this they each fetched it, each on
their own timer. That was three identical requests a minute against an API
with a rate limit, to answer one question.

It lives in a provider rather than a hook for exactly that reason: a hook
would still be one fetch per caller.
```

That is the clearest statement of **when Context earns its place**: not merely
"several components need this data", but "several components need *the same
instance* of this data".

---

## 5.10 The guard, once more

```tsx
export default function TutorLayout() {
  const { user, loading } = useAuth()

  if (loading) return <div className="route-fallback" aria-hidden="true" />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'tutor') return <Navigate to="/guardian/tuitions" replace />

  return ( ... )
}
```

Walk through the three ways someone arrives at `/tutor/tuitions`:

**Signed in, cache present.** `useState` seeds `user` from `localStorage` and
`loading` as `false` (`Boolean(getToken()) && !readCachedUser()` → `true && false`
→ `false`). The layout renders on the very first paint. `/auth/me` confirms in
the background; if it disagrees, `setUser` corrects the screen.

**Signed in, no cache** (new device, cleared storage). `loading` starts `true`,
so the placeholder shows. `/auth/me` returns, `setUser` + `setLoading(false)`
fire, the layout renders.

**Not signed in.** `getToken()` is null, so `user` is `null` and `loading` is
`false`. The effect's early branch sets loading false again. `!user` →
`<Navigate to="/login" replace />`.

The `loading` check must come first. Without it, case 2 would redirect a
perfectly valid session to `/login` in the half-second before `/auth/me`
answered.

---

## 5.11 When *not* to use Context

Context is a sledgehammer. Everything in it re-renders every consumer when the
value changes, and it makes components harder to reason about in isolation.

Your app uses exactly two contexts, and both pass this test: *the same instance*
is needed in distant places. Everything else is plain props and local state —
which is correct. `FindTuitions` owns its `filters` with `useState` and passes
them to `FilterPanel` as props. `MyBids` owns its tab. `SubjectPicker` owns its
draft. None of those belong in Context.

A reasonable decision order:

1. Local `useState` — the default.
2. Lift it to the nearest common parent, pass as props.
3. Put it in the URL (`useSearchParams`), if it should be shareable/reloadable.
4. Context — only when (2) means drilling through components that don't care,
   *and* the value is genuinely app-wide.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **Prop drilling** | Threading a prop through components that don't use it. |
| **Context** | A value broadcast from a Provider to any descendant. |
| **`createContext(default)`** | Makes the channel. |
| **`<Ctx.Provider value={...}>`** | Broadcasts. Compared by reference. |
| **`useContext(Ctx)`** | Reads the nearest Provider's value. |
| **Custom hook** | A `use*` function wrapping other hooks. |
| **`children`** | The special prop holding what's between the tags. |
| **`ReactNode`** | Type for anything renderable. |
| **Lazy initial state** | `useState(() => expensive())` — runs once, not per render. |
| **`useMemo`** | Caches a computed value between renders. |
| **`useCallback`** | Caches a function's identity between renders. |
| **Referential equality** | Comparing by object identity, not contents. |
| **`instanceof`** | Runtime class check; narrows an `unknown`. |
| **State setters are stable** | `setX` never changes; never a needed dependency. |

Next: [6 — The API client](06-the-api-client.md)
