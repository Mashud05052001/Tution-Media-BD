# 7 — `useAsync`, `useDebounced`, `usePoll`

> File: `src/shared/api/hooks.ts`

Most React apps install TanStack Query or SWR for this. Yours is 210 lines of
your own code, and reading it is the single best way to understand how React
data fetching actually works — because nothing is hidden.

The file's own header states the design brief:

```
Deliberately not a query library — the app has a handful of screens. What it
does borrow from one is the behaviour that matters on a slow connection:

- a superseded request is aborted, so a fast filter change does not leave
  several board fetches racing and the loser overwriting the winner;
- previous data stays on screen while the next fetch runs, so changing a
  filter does not blank the page and reflow it twice;
- a page you have already seen comes back instantly and refreshes behind
  you, instead of showing a spinner for data that has not changed.
```

Those three bullets are the whole chapter. Let's see how each is implemented.

---

## 7.1 Why you can't just use `useEffect` + `fetch`

The obvious version:

```tsx
const [data, setData] = useState(null)
useEffect(() => {
  fetch('/tuitions').then(r => r.json()).then(setData)
}, [])
```

It works until a user does something. Then:

1. **Race conditions.** Change the filter twice quickly; request A and request B
   are both in flight. B returns first, A returns second and overwrites it. The
   screen shows the *wrong* results, and nothing in the code looks broken.
2. **Setting state after unmount.** Navigate away before the response arrives;
   `setData` runs on a dead component and leaks.
3. **Blanking on every refetch.** `setData(null)` before refetching makes the
   page jump and reflow twice.
4. **Nothing cached.** Go to a page, come back, wait for a spinner again for
   data that hasn't changed.
5. **No error state, no loading state, no manual reload.**

`useAsync` solves all five.

---

## 7.2 The module-level cache

```ts
/**
 * What each cache key last resolved to.
 *
 * Module scope, so it survives unmounting a page and lives exactly as long as
 * the tab does. It is a render cache and nothing more: every entry is
 * revalidated the moment it is read, so a stale value is on screen only for
 * the length of one request, and a reload starts empty.
 */
const cache = new Map<string, unknown>()

/** Forget cached pages. Called on sign-out, so the next account starts clean. */
export function clearAsyncCache() {
  cache.clear()
}
```

A `Map` outside the component. Like `loading` in `GoogleButton`, module scope
means **one instance for the whole page**, surviving mounts and unmounts.

`Map<string, unknown>` — `unknown` because the cache holds every type in the
app at once. `unknown` is TypeScript's honest "I don't know", unlike `any`,
which switches checking off. Values are cast back on the way out:

```ts
cache.get(key) as T
```

The docstring is careful to say what this cache *isn't*: it's not a source of
truth, and it's not persisted. Every read is immediately revalidated, so stale
data lives for one request. A page reload starts from nothing.

And `clearAsyncCache()` is called from exactly one place — `logout` in
`AuthProvider` — for the reason in chapter 5: the next person on a shared
computer must not see the previous person's board.

---

## 7.3 The shape of a result

```ts
export interface Async<T> {
  data: T | null
  /** True only for the first load, when there is nothing to show yet. */
  loading: boolean
  /** True while any fetch is in flight, including a refresh over stale data. */
  refreshing: boolean
  error: string | null
  reload: () => void
  /**
   * Replace the value without a round trip — for when a mutation's outcome is
   * already known and refetching would only cost a wait. Writes through to the
   * cache, so navigating away and back does not resurrect the old value.
   */
  mutate: (next: T | ((current: T | null) => T)) => void
}

export interface AsyncOptions {
  enabled?: boolean
  /**
   * Opt in to the cross-navigation cache under this key. Include anything the
   * fetcher varies on — a filtered board is not the same page as an unfiltered
   * one. Omit it for anything that must be read fresh.
   */
  key?: string
}
```

### `loading` vs `refreshing` — the distinction that makes the UI feel fast

| | `loading` | `refreshing` |
|---|---|---|
| Meaning | First load, nothing on screen yet | Any fetch in flight, including over existing data |
| Render | A skeleton or "Loading…" | Nothing, or a subtle indicator |

The implementation is the last line of the hook:

```ts
return { data, loading: refreshing && data === null, refreshing, error, reload, mutate }
```

`loading` is **derived** — `refreshing` AND nothing to show. So:

- First visit: `refreshing: true`, `data: null` → `loading: true` → skeleton.
- Revisit with a cached value: `refreshing: true`, `data: [...]` →
  `loading: false` → the cached list renders instantly while the refresh runs
  silently behind it.

That second case is the "comes back instantly and refreshes behind you"
behaviour. `FindTuitions` branches on `loading`, never on `refreshing`:

```tsx
{board.error ? (
  <EmptyState title="Could not load tuitions" body={board.error} ... />
) : board.loading ? (
  <div className="find__list">
    {[0, 1, 2].map((i) => (
      <div key={i} className="find__skeleton" aria-hidden="true" />
    ))}
  </div>
) : tuitions.length > 0 ? (
  ...
```

---

## 7.4 `useAsync`, line by line

```ts
/**
 * `fetcher` receives an AbortSignal and must be stable — wrap it in useCallback
 * at the call site, or the effect re-runs on every render.
 *
 * The second argument accepts a bare boolean for the common "is this ready to
 * run" case, so existing call sites read unchanged.
 */
export function useAsync<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  options: boolean | AsyncOptions = true,
): Async<T> {
  const { enabled = true, key } = typeof options === 'boolean' ? { enabled: options } : options
```

### The flexible second argument

```ts
useAsync(load, Boolean(id))                  // just "is it ready?"
useAsync(loadBoard, { key: 'board:...' })    // cached, always enabled
useAsync(loadNotes, { enabled: signedIn, key: 'notifications' })  // both
```

`typeof options === 'boolean' ? { enabled: options } : options` normalises the
two forms into one object. This is a **union parameter type** —
`boolean | AsyncOptions` — and the `typeof` check is TypeScript **narrowing**:
inside each branch, the compiler knows which type you have.

### State

```ts
  // Seeded from the cache during the first render, not in an effect, so a
  // revisited page paints with its content already there rather than painting
  // empty and then filling in.
  const [data, setData] = useState<T | null>(() =>
    key !== undefined && cache.has(key) ? (cache.get(key) as T) : null,
  )
  const [refreshing, setRefreshing] = useState(enabled)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
```

Lazy initial state again, and the comment makes the point precisely: seeding in
`useState` means the **first paint** already has the data. Seeding in a
`useEffect` would paint empty first, then paint again — a visible flash.

`nonce` ("number used once") is a counter whose only job is to be a dependency.
More on it under `reload`.

### Tracking which request is current

```ts
  // Which fetch is the current one. A response from an earlier call is ignored
  // even if it arrives last, which is what makes rapid filter changes safe.
  const latest = useRef(0)
```

This is the **race-condition fix**, and it's worth understanding deeply.

```
t=0ms    filter = "Zindabazar"   → request A starts, id = 1, latest.current = 1
t=50ms   filter = "Mirabazar"    → request B starts, id = 2, latest.current = 2
t=300ms  B resolves  → id 2 === latest.current 2 → setData(B) ✓
t=800ms  A resolves  → id 1 !== latest.current 2 → ignored    ✓
```

Without it, A's slower response would overwrite B's and you'd see Zindabazar
results while the UI says Mirabazar.

Why a **ref** and not state? Because changing it must not cause a re-render —
it's bookkeeping, not display. And because a ref is read *at the moment the
promise resolves*, so it always sees the newest value. A state variable captured
in that closure would be the value from when the effect ran. That distinction is
the whole reason refs exist.

### Reacting to a changed key

```ts
  // Reading a different key means a different page: show what is cached for it
  // immediately rather than leaving the previous key's data up.
  const lastKey = useRef(key)
  if (lastKey.current !== key) {
    lastKey.current = key
    const seeded = key !== undefined && cache.has(key) ? (cache.get(key) as T) : null
    setData(seeded)
  }
```

This is unusual: **calling `setData` during render**, not in an effect.

It's a documented React pattern sometimes called "adjusting state when a prop
changes". React notices a state update during render, discards the in-progress
render output, and immediately re-runs the component with the new value — before
touching the DOM. So nothing flickers.

Why not an effect? An effect runs *after* the browser paints. You would see one
frame of the old key's data under the new key's heading. Here the swap happens
before any paint.

In `FindTuitions` the key is built from the filters:

```tsx
const board = useAsync(loadBoard, {
  key: `board:${JSON.stringify([areas, curricula, timeOfDay, minBudget, q, sort])}`,
})
```

so changing a filter changes the key. If you've seen that exact filter
combination before, its results appear instantly and refresh behind you. If not,
`data` becomes `null` and the skeleton shows — correct, because there is
genuinely nothing to show.

### The effect

```ts
  useEffect(() => {
    if (!enabled) {
      setRefreshing(false)
      return
    }

    const id = ++latest.current
    const controller = new AbortController()
    setRefreshing(true)
    setError(null)

    fetcher(controller.signal)
      .then((value) => {
        if (key !== undefined) cache.set(key, value)
        if (latest.current === id) {
          setData(value)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        // An abort is this hook's own doing, never something to show.
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (latest.current !== id) return
        setError(err instanceof ApiError ? err.message : 'Could not reach the server')
      })
      .finally(() => {
        if (latest.current === id) setRefreshing(false)
      })

    return () => controller.abort()
  }, [fetcher, enabled, nonce, key])
```

**`if (!enabled)`** — the escape hatch for "not ready yet". `BidPreview` uses it:

```tsx
const { data, loading, error } = useAsync(load, Boolean(id))
```

No `id`, no request. `NotificationsProvider` uses it for sign-in state:

```tsx
const notes = useAsync(loadNotes, { enabled: signedIn, key: 'notifications' })
```

This is why hooks can be called unconditionally (rule of hooks) while the *work*
is conditional. You never skip the hook; you disable it.

**`const id = ++latest.current`** — pre-increment: bump, then read. Request 1
gets id 1, request 2 gets id 2.

**`new AbortController()`** — one per fetch. Its `.signal` goes to `fetcher`,
which passes it to `api()`, which passes it to `fetch`.

**`return () => controller.abort()`** — the cleanup. React runs it before the
effect re-runs, and on unmount. So changing a filter genuinely cancels the
previous HTTP request rather than just ignoring it — bandwidth saved on a slow
connection, and one fewer request against the backend's rate limit.

> Note the belt-and-braces: *both* `abort()` and the `latest` check. The abort
> handles the common case; the `latest` check covers a response already in
> flight that can't be stopped.

**Caching before the `latest` check:**

```ts
if (key !== undefined) cache.set(key, value)
if (latest.current === id) { setData(value); setError(null) }
```

Deliberate ordering. Even a superseded response is *valid data for its own key* —
so it's worth caching. It just isn't what the component should display now.

**`.finally()`** — `refreshing` goes false whether it succeeded, failed or was
aborted. Guarded by the `latest` check so a stale request doesn't clear the flag
for the current one.

**The dependency array `[fetcher, enabled, nonce, key]`:**

| Dep | Causes a refetch when… |
|---|---|
| `fetcher` | the fetch function changes — i.e. its `useCallback` deps changed |
| `enabled` | it becomes ready to run |
| `nonce` | `reload()` was called |
| `key` | you navigated to a different logical page |

And this is why the docstring insists:

```
`fetcher` receives an AbortSignal and must be stable — wrap it in useCallback
at the call site, or the effect re-runs on every render.
```

An un-memoised fetcher is a fresh function object each render → `[fetcher]`
differs → effect re-runs → fetch → `setData` → re-render → fresh function →
fetch → … an infinite request loop. **Every single call site in this app wraps
its fetcher in `useCallback`.** That's not style; it's required.

### `reload` and the nonce trick

```ts
  const reload = useCallback(() => setNonce((n) => n + 1), [])
```

How do you make an effect re-run on command? You can't call it directly. So you
change something it depends on. `nonce` exists purely as that lever — its value
is meaningless, only its *change* matters.

Used wherever something external might have altered the data:

```tsx
// TuitionBids.tsx — after accepting a bid, both the list and the post changed
await api(`/bids/${bidId}/${action}`, { method: 'POST' })
bids.reload()
post.reload()
```

```tsx
// MyBids.tsx — a guardian's decision arrives from the other side
const refresh = useCallback(() => {
  reloadPosts()
  reloadUpdates()
}, [reloadPosts, reloadUpdates])
usePoll(refresh, 60_000)
```

`setNonce(n => n + 1)` uses the updater form (chapter 2), so `reload` depends on
nothing and `useCallback(..., [])` makes it permanently stable — which matters,
because callers put it in their own dependency arrays.

### `mutate` — updating without a round trip

```ts
  const mutate = useCallback(
    (next: T | ((current: T | null) => T)) => {
      setData((current) => {
        const value = typeof next === 'function' ? (next as (c: T | null) => T)(current) : next
        if (key !== undefined) cache.set(key, value)
        return value
      })
    },
    [key],
  )
```

Accepts either a value or an updater function, mirroring `setState`. The
critical line is `cache.set(key, value)` — it **writes through to the cache**, so
navigating away and back doesn't resurrect the pre-mutation value.

The `as` cast is a TypeScript nuisance: `T` could itself be a function type, so
the compiler can't narrow `typeof next === 'function'` on its own.

This is the engine behind every optimistic update in the app:

```tsx
// FindTuitions.tsx — flip one card's bookmark
mutateBoard((current) =>
  (current ?? []).map((t) => (String(t.id) === id ? { ...t, saved } : t)),
)

// MyBids.tsx — drop a withdrawn bid immediately
posts.mutate((current) => (current ?? []).filter((p) => p.my_bid?.id !== bidId))

// NotificationsProvider.tsx — mark one read
mutateNotes((current) =>
  (current ?? []).map((n) => {
    if (n.id !== id || n.read_at) return n
    changed = true
    return { ...n, read_at: now }
  }),
)

// Messages.tsx — show a message before the server confirms it
messages.mutate((current) => [...(current ?? []), pending])
```

All immutable (chapter 2): `.map`, `.filter`, spread. Never `push` or direct
assignment.

---

## 7.5 `useDebounced`

```ts
/**
 * Returns `value` only once it has stopped changing for `delay` ms.
 *
 * The search box needs this: it is wired to the board fetch, so without it
 * typing "physics" fires seven requests and only the last one's result is
 * wanted. Filters that change by click are not debounced — one click is one
 * intent — so only the text input passes through here.
 */
export function useDebounced<T>(value: T, delay = 300): T {
  const [settled, setSettled] = useState(value)

  useEffect(() => {
    if (value === settled) return
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay, settled])

  return settled
}
```

Eleven lines. The mechanism:

1. `value` changes (a keystroke) → effect runs → `setTimeout` for 300ms.
2. Another keystroke before 300ms → effect **cleans up first**, clearing that
   timeout → new timeout.
3. 300ms with no change → the timeout fires → `setSettled(value)` →
   the returned value finally updates.

**The cleanup function is the entire trick.** React guarantees cleanup runs
before the effect re-runs, so each keystroke cancels the previous pending
update.

`if (value === settled) return` stops a pointless timer once they've converged.

Used in `FindTuitions`:

```tsx
// Only the typed query is debounced. Clicking a filter is a single, decided
// action and should fetch at once; typing is not, and firing a board request
// per keystroke made the search box the slowest thing on the page.
const q = useDebounced(filters.q.trim(), 300)
```

And note what gets wired where:

```tsx
value={filters.q}                               // the input shows every keystroke
onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
```

```tsx
const loadBoard = useCallback(
  (signal: AbortSignal) => api<ApiTuition[]>('/tuitions', { signal, params: { ..., q: q || undefined, ... } }),
  [areas, curricula, timeOfDay, minBudget, q, sort],   // ← the DEBOUNCED q
)
```

The input stays perfectly responsive (it renders `filters.q` immediately) while
the network only sees `q`. That split — instant UI, delayed side effect — is the
point.

There's one more deliberate detail in `FindTuitions`:

```tsx
// Depends on the individual filter values rather than the `filters` object,
// so a state update that leaves them unchanged — a keystroke that the
// debounce has not released yet — does not restart the fetch.
const { areas, curricula, timeOfDay, minBudget, sort } = filters
```

If `loadBoard` depended on `[filters]`, every keystroke would create a new
`filters` object → new `loadBoard` → the effect re-runs → the debounce
accomplishes nothing. Destructuring down to primitives means the dependency
array compares **values**, not object identity. Debouncing without this would be
silently broken.

---

## 7.6 `usePoll`

```ts
/**
 * Re-run something on a timer, but only while the tab is actually in front of
 * the reader.
 *
 * The bell and the thread list both need to notice things that happened
 * elsewhere, and this app has no socket. Polling a hidden tab would spend a
 * phone's battery and the API's rate limit on a screen nobody is looking at,
 * so the timer is dropped on hide and fires once immediately on return —
 * which is the moment the answer is most likely to have changed.
 */
export function usePoll(reload: () => void, ms: number, enabled = true) {
  // Held in a ref so a caller passing an inline closure does not restart the
  // interval on every render.
  const saved = useRef(reload)
  saved.current = reload

  useEffect(() => {
    if (!enabled || ms <= 0) return

    let timer: ReturnType<typeof setInterval> | undefined

    const start = () => {
      if (timer === undefined) timer = setInterval(() => saved.current(), ms)
    }
    const stop = () => {
      if (timer !== undefined) {
        clearInterval(timer)
        timer = undefined
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        saved.current()
        start()
      } else {
        stop()
      }
    }

    if (document.visibilityState === 'visible') start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [ms, enabled])
}
```

### The ref trick again

```tsx
const saved = useRef(reload)
saved.current = reload
```

Identical to `handler` in `GoogleButton` (chapter 4). The interval is created
once and calls `saved.current()`, which is always the newest `reload`. Without
this, `[reload]` in the dependency array would tear down and recreate the
interval every render for any caller passing an inline function — and
`Messages.tsx` does exactly that:

```tsx
usePoll(threads.reload, 30_000)
```

### `visibilitychange`

The browser fires this when you switch tabs or minimise. `document.visibilityState`
is `'visible'` or `'hidden'`.

| Event | Action |
|---|---|
| Tab hidden | `stop()` — clear the interval. No requests. |
| Tab visible | `saved.current()` **immediately**, then `start()` |

The immediate call on return is the thoughtful bit. You come back after 10
minutes; waiting another 45 seconds for the bell to update would be absurd. The
moment of return is precisely when the data is most likely to have changed.

The `timer === undefined` guards in `start`/`stop` prevent creating two
intervals or clearing one twice — `visibilitychange` can fire in ways you don't
expect across browsers.

`ReturnType<typeof setInterval>` is a TypeScript workaround: `setInterval`
returns a `number` in browsers but a `Timeout` object in Node. This says
"whatever type this function returns here", so the same code type-checks in
both.

### The cleanup removes the listener

```tsx
return () => {
  stop()
  document.removeEventListener('visibilitychange', onVisibility)
}
```

Both. An interval left running after unmount keeps calling `reload` on a dead
component forever; a listener left attached accumulates one per mount. This is
the classic React memory leak, and the cleanup function is the only defence.

### The polling intervals in your app

| Where | Interval | Why |
|---|---|---|
| `NotificationsProvider` | 45s | The bell and both nav badges. |
| `Messages` thread list | 30s | New threads and unread counts. |
| `Messages` open conversation | 12s | The most time-sensitive thing on screen. |
| `MyBids` | 60s | A guardian's decision arrives from the other side. |

These are reasoned, not arbitrary: faster where the user is actively waiting,
slower where they aren't. All of them stop when the tab is hidden.

> Polling is the pragmatic choice here. WebSockets would be truer real-time but
> mean a persistent connection, reconnection handling, and server-side state —
> considerable work for a marketplace where a 12-second delay on a chat message
> is tolerable. If messaging volume grows, this is the thing to revisit.

---

## 7.7 Every call site, grouped

**Simple, no cache** — must always be fresh:

```tsx
// BidPreview.tsx — the bid count and your own bid must be current
const load = useCallback(() => api<ApiTuition>(`/tuitions/${id}`), [id])
const { data, loading, error } = useAsync(load, Boolean(id))

// TuitionBids.tsx — decisions change this constantly
const loadPost = useCallback(() => api<ApiTuition>(`/tuitions/${id}`), [id])
const post = useAsync(loadPost, Boolean(id))
const loadBids = useCallback(() => api<ApiBidWithTutor[]>(`/tuitions/${id}/bids`), [id])
const bids = useAsync(loadBids, Boolean(id))
```

**Cached under a fixed key** — the same page every time:

```tsx
const profile = useAsync(loadProfile, { key: 'profile:tutor' })
const posts   = useAsync(loadPosts,   { key: 'bids:posts' })
const updates = useAsync(loadUpdates, { key: 'updates' })
const saved   = useAsync(loadSaved,   { key: 'tuitions:saved' })
const threads = useAsync(loadThreads, { key: 'chat:threads' })
```

**Cached under a computed key** — a different page per filter set:

```tsx
const board = useAsync(loadBoard, {
  key: `board:${JSON.stringify([areas, curricula, timeOfDay, minBudget, q, sort])}`,
})
```

**Enabled conditionally:**

```tsx
const notes = useAsync(loadNotes, { enabled: signedIn, key: 'notifications' })
const chat = useAsync(loadUnread, { enabled: signedIn, key: 'chat:unread' })
```

**Deliberately *not* cached**, with the reason written down:

```tsx
// Messages.tsx
// Not cached by key: a thread read from cache would paint messages that may
// already have been answered, and this is the one screen where that matters.
const messages = useAsync(loadMessages)
usePoll(messages.reload, 12_000)
```

### Keys that are shared on purpose

`'updates'` appears twice — in `MyBids` and in `HiredBanner`:

```tsx
// HiredBanner.tsx
// Same cache key as the Updates page, so arriving from there costs nothing.
const updates = useAsync(load, { key: 'updates' })
```

Same key, same endpoint, one cache entry. The tutor's board shows the hired
banner instantly because `MyBids` already filled that entry.

`'profile:tutor'` is shared between `FindTuitions`, `TutorProfile` and
`TeachingProfile` — and `TeachingProfile` writes through to it after saving:

```tsx
const saved = await api<ApiTutorProfile>('/profiles/tutor', { method: 'PUT', body })
// Same cache key the board reads, so its chips reflect the edit without
// another request.
profile.mutate(saved)
```

Edit your subjects, and the board's green "matches you" chips are correct the
moment you land on it — with no extra request. **The cache key is the contract
between screens**, which is why the option's docstring warns you to include
everything the fetcher varies on.

---

## 7.8 Choosing a strategy, as this app does

| Situation | Approach |
|---|---|
| A list you'll navigate back to | `key`, so it returns instantly |
| Filtered/paginated | `key` including every filter value |
| Must be current (an open chat) | no `key` + `usePoll` |
| Needs a param that might be missing | `enabled: Boolean(param)` |
| Changes because of someone else | `usePoll` |
| You just caused the change and know the result | `mutate` (optimistic) |
| You caused it but the result is complex | `reload()` |

That last pair is a real distinction in your code. Compare:

```tsx
// MyBids.tsx — withdrawing: you know exactly what the list becomes
posts.mutate((current) => (current ?? []).filter((p) => p.my_bid?.id !== bidId))
await api(`/bids/${bidId}`, { method: 'DELETE' })
```

```tsx
// TuitionBids.tsx — accepting: the post's status changes, other bids may be
// auto-declined, a thread may open. Too much to predict.
await api(`/bids/${bidId}/${action}`, { method: 'POST' })
bids.reload()
post.reload()
```

Optimistic updates are for changes whose outcome you can compute locally. When
the server does more than you can model, refetch.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **Race condition** | Two in-flight requests; the slower overwrites the newer. |
| **Request id guard** | A `useRef` counter so only the newest response is used. |
| **Revalidate** | Show cached data immediately, refresh behind it. |
| **`loading` vs `refreshing`** | Nothing to show yet vs. a fetch is running. |
| **Nonce** | A counter whose only job is to change and trigger an effect. |
| **`mutate`** | Replace cached data locally without a request. |
| **Optimistic update** | Show the result before the server confirms; revert on failure. |
| **Debounce** | Act only after input has stopped for N ms. |
| **Polling** | Re-fetch on a timer because there's no push channel. |
| **`visibilitychange`** | Browser event for tab focus; used to pause polling. |
| **Cache key** | A string identifying a logical page; shared keys share data. |
| **`unknown`** | TypeScript's honest "no type info" — safer than `any`. |
| **Narrowing** | A `typeof`/`instanceof` check that refines a union type. |
| **`ReturnType<typeof f>`** | The return type of a function, whatever it is. |

Next: [8 — The Find Tuitions board](08-find-tuitions-board.md)
