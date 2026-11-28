# 6 — The API client: one function for every request

> Frontend: `src/shared/api/client.ts`, `src/shared/api/types.ts`
> Backend: `app/main.py`, `app/deps.py`, `app/ratelimit.py`

Every single network call in this application goes through one function:
`api()`. Not one component calls `fetch` directly. That's a deliberate choice,
and this chapter is about what it buys.

---

## 6.1 The whole file

`src/shared/api/client.ts`:

```ts
/**
 * Thin fetch wrapper.
 *
 * Holds the base URL, attaches the bearer token, and turns non-2xx responses
 * into a typed error the UI can render.
 */

/**
 * Vite inlines this at build time, so it has to be set wherever the bundle is
 * built — not where it runs. Falling back to localhost in a deployed build is
 * what makes a live site quietly call the visitor's own machine, so outside
 * development a missing value is an error rather than a default.
 */
const configured = import.meta.env.VITE_API_URL as string | undefined
const BASE = configured ?? (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '')

if (!BASE) {
  console.error(
    'VITE_API_URL is not set. This build cannot reach an API — set it in the ' +
      'hosting project and redeploy, since Vite bakes it in at build time.',
  )
}

const TOKEN_KEY = 'tuitionbd.token'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    // Private mode — the session simply does not persist.
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  /** Query params; undefined and empty arrays are dropped. */
  params?: Record<string, string | number | boolean | string[] | undefined>
  signal?: AbortSignal
}

function buildUrl(path: string, params?: Options['params']): string {
  const url = new URL(BASE + path)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === '' ) continue
      if (Array.isArray(value)) {
        // FastAPI reads repeated keys as a list.
        value.forEach((v) => url.searchParams.append(key, v))
      } else {
        url.searchParams.set(key, String(value))
      }
    }
  }
  return url.toString()
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const { method = 'GET', body, params, signal } = options
  const token = getToken()

  if (!BASE) {
    throw new ApiError(0, 'This site is not configured with an API address.')
  }

  let res: Response
  try {
    res = await fetch(buildUrl(path, params), {
      method,
      signal,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (err) {
    // An aborted request is the caller's doing, not a failure worth reporting.
    if (err instanceof DOMException && err.name === 'AbortError') throw err

    // fetch rejects identically for a server that is down, a request blocked
    // by something in front of it, and a CORS refusal — and a blocked response
    // cannot be read, so there is nothing in it to inspect. Asking a second,
    // simpler question separates the cases: if /health answers, the API is
    // reachable from this browser and it was *this* request that was stopped.
    let reachable = false
    try {
      const probe = await fetch(`${BASE}/health`, { method: 'GET' })
      reachable = probe.ok
    } catch {
      reachable = false
    }

    console.error(
      `[api] ${method} ${path} could not be sent.`,
      reachable
        ? 'The API answered /health, so it is up and this request was blocked ' +
            'on its way there — check the Network tab for a CORS message.'
        : 'The API did not answer /health either, so it is unreachable from here.',
      err,
    )

    if (!navigator.onLine) {
      throw new ApiError(0, 'You appear to be offline. Check your connection and try again.')
    }

    throw new ApiError(
      0,
      reachable
        ? 'The server is up, but this request was blocked before it arrived. ' +
            'Signing out and back in usually clears it.'
        : `Could not reach the API at ${BASE}.`,
    )
  }

  if (res.status === 204) return undefined as T

  const text = await res.text()
  const data = text ? JSON.parse(text) : null

  if (!res.ok) {
    // FastAPI puts the message in `detail`; validation errors make it a list.
    const detail = data?.detail
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? (detail[0]?.msg ?? 'Request failed')
          : `Request failed (${res.status})`
    throw new ApiError(res.status, message)
  }

  return data as T
}
```

154 lines doing the work a 40KB library would otherwise do. Let's go through it.

---

## 6.2 The base URL, and a deliberate refusal to guess

```ts
const configured = import.meta.env.VITE_API_URL as string | undefined
const BASE = configured ?? (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '')
```

`import.meta.env.DEV` is a boolean Vite provides: `true` under `npm run dev`,
`false` in a production build.

So:

| Situation | `BASE` |
|---|---|
| `VITE_API_URL` is set | that value |
| Not set, running `npm run dev` | `http://127.0.0.1:8000` (your local FastAPI) |
| Not set, production build | `''` — **and every call throws** |

That last row is the interesting decision, and the comment explains it:

> Falling back to localhost in a deployed build is what makes a live site
> quietly call the visitor's own machine, so outside development a missing value
> is an error rather than a default.

Picture the bug it prevents. You deploy to Vercel having forgotten the env var.
With a localhost fallback, every visitor's browser tries to reach *their own*
`127.0.0.1:8000`, which obviously isn't running your API. The error is a
connection failure with no hint of the real cause, and it only reproduces in
production.

With `''`, you get a specific error, immediately, naming the fix:

```ts
if (!BASE) {
  console.error(
    'VITE_API_URL is not set. This build cannot reach an API — set it in the ' +
      'hosting project and redeploy, since Vite bakes it in at build time.',
  )
}
```

and at call time:

```ts
if (!BASE) {
  throw new ApiError(0, 'This site is not configured with an API address.')
}
```

> **The principle:** a default that is *silently wrong* is worse than no default.
> Fail loudly where the mistake was made.
>
> `GoogleButton.tsx` makes the same call for `VITE_GOOGLE_CLIENT_ID`, with an
> on-screen message as well as a console one.

---

## 6.3 `ApiError` — a custom error class

```ts
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}
```

Plain JavaScript class inheritance. `extends Error` makes it a real error —
throwable, catchable, with a stack trace. `super(message)` calls `Error`'s
constructor. The extra field is `status`.

This is what lets the whole app ask two different questions about a failure:

```tsx
// Login.tsx — "is this a message worth showing?"
setError(err instanceof ApiError ? err.message : 'Could not reach the server')

// AuthProvider.tsx — "is this specifically a rejected session?"
if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
  setToken(null)
  ...
}
```

Without the class, you'd be string-matching error messages — fragile and
untypeable.

The `instanceof ApiError ? ... : ...` ternary appears in `Login`, `BidModal`,
`PostTuition`, `TuitionBids`, `TeachingProfile` and `Messages`. The `else`
branch exists because `catch` receives `unknown` — a bug in your own code throws
a `TypeError`, not an `ApiError`, and showing a user "Cannot read properties of
undefined" is worse than showing a generic line.

---

## 6.4 Token storage, and why every access is in a `try`

```ts
export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    // Private mode — the session simply does not persist.
    return null
  }
}
```

`localStorage.getItem` **can throw**. Safari in private browsing, some embedded
webviews, and any browser with site data blocked will raise a `SecurityError`
on access.

An unhandled throw here would crash the app at startup for those users — they'd
see a white page, and you'd never hear about it. The `try/catch` degrades
instead: no stored session, so they sign in again. Annoying, not broken.

The same defensive wrapping appears in `AuthProvider.readCachedUser` /
`writeCachedUser` and in `HiredBanner.readDismissed` / `writeDismissed`. It's
consistent, and worth copying into anything new you write that touches storage.

### Where the token lives, and the honest trade-off

`localStorage` is readable by any JavaScript on the page, which means a
successful XSS attack (injecting a script into your site) can steal the token.
A cookie marked `HttpOnly` cannot be read by JavaScript at all.

The reason this app uses `localStorage` anyway is that the API is on a different
origin, which makes cookies substantially harder — `SameSite`, CSRF protection,
`credentials: 'include'`, and a CORS config that can no longer use a wildcard.
The backend comment acknowledges the shape of this:

```python
# Every endpoint authenticates from an Authorization header, never a
# cookie, so credentialed requests are not needed. Leaving them off is
# what lets a wildcard stay a plain "Access-Control-Allow-Origin: *"
# instead of being echoed back per origin.
allow_credentials=not _allow_any_origin,
```

It is the normal choice for a separate SPA + API, and the mitigation is to not
have XSS: React escapes everything you interpolate into JSX by default, and this
codebase never uses `dangerouslySetInnerHTML`. (That prop's alarming name is
deliberate — it's the one way to inject raw HTML, and it's how XSS usually gets
in.)

---

## 6.5 `buildUrl` — query strings, including arrays

```ts
function buildUrl(path: string, params?: Options['params']): string {
  const url = new URL(BASE + path)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === '' ) continue
      if (Array.isArray(value)) {
        // FastAPI reads repeated keys as a list.
        value.forEach((v) => url.searchParams.append(key, v))
      } else {
        url.searchParams.set(key, String(value))
      }
    }
  }
  return url.toString()
}
```

`new URL()` and `searchParams` are built-in browser APIs that handle encoding
correctly. Building a query string by hand (`'?q=' + value`) breaks the moment
someone searches for `Math & Physics`.

**Dropping empties** — `if (value === undefined || value === '') continue` —
means the caller can pass a whole object of possible filters and let this decide
what's actually a filter. `FindTuitions` relies on it:

```tsx
params: {
  area: areas,
  curriculum: curricula,
  time_of_day: timeOfDay || undefined,
  min_budget: minBudget || undefined,
  q: q || undefined,
  sort,
  limit: 30,
},
```

`timeOfDay || undefined` converts `''` to `undefined` — both are dropped, so
"no time filter" produces no parameter at all rather than `time_of_day=`.

**`append` vs `set`** is the key distinction:

- `set('area', 'Zindabazar')` — replaces any existing `area`.
- `append('area', 'Zindabazar')` then `append('area', 'Mirabazar')` — produces
  `?area=Zindabazar&area=Mirabazar`.

That repeated-key form is what FastAPI expects for a list parameter. On the
backend it arrives as a Python list — from `app/routers/tuitions.py`:

```python
def list_tuitions(
    db: DbSession,
    viewer: OptionalUser,
    area: Annotated[list[str] | None, Query()] = None,
    curriculum: Annotated[list[Curriculum] | None, Query()] = None,
    time_of_day: TimeOfDay | None = None,
    min_budget: int = 0,
    q: str | None = None,
    sort: Sort = "newest",
    limit: int = Query(default=30, le=100),
    offset: int = 0,
):
```

So the tutor ticking two areas in `FilterPanel` ends up as a two-element Python
list, with no manual joining or splitting on either side.

`Options['params']` is an **indexed access type** again — "whatever type the
`params` field of `Options` is". The two stay in sync automatically.

---

## 6.6 The request

```ts
res = await fetch(buildUrl(path, params), {
  method,
  signal,
  headers: {
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  },
  body: body ? JSON.stringify(body) : undefined,
})
```

### Conditional object spread

```ts
...(token ? { Authorization: `Bearer ${token}` } : {})
```

Spreading `{}` adds nothing. So this reads as: "include the `Authorization`
header only if there is a token." Same for `Content-Type`, which is only correct
when there's actually a body.

This matters for the one endpoint called before a token exists —
`POST /auth/google`. It simply goes out without the header, and the backend's
`optional_user` / the auth router don't require one.

### `JSON.stringify(body)`

Objects become JSON text. `{ amount: 5000, message: null }` becomes
`'{"amount":5000,"message":null}'`. FastAPI parses it back with Pydantic and
validates it against the schema.

### `signal` — cancelling in flight

`AbortSignal` is the browser's cancellation mechanism. Pass one, and calling
`.abort()` on its controller kills the request. `useAsync` creates one per fetch
(chapter 7):

```tsx
const controller = new AbortController()
...
fetcher(controller.signal)
...
return () => controller.abort()
```

The token read happens **per call**, not at module load:

```ts
const token = getToken()
```

Which means the moment `adopt` writes the token in chapter 4, the very next call
carries it. No re-initialisation, no stale reference.

---

## 6.7 The network-failure branch — the cleverest part of the file

```ts
} catch (err) {
  if (err instanceof DOMException && err.name === 'AbortError') throw err
  ...
```

`fetch` only rejects for *network*-level problems. A 404 or a 500 **resolves
normally** — you have to check `res.ok` yourself. That trips up almost everyone
coming from axios, which rejects on error statuses.

**Aborts are re-thrown untouched.** An abort isn't a failure; it's `useAsync`
deliberately cancelling a superseded request. Wrapping it in an `ApiError` would
make `useAsync` display "could not reach the server" every time you typed a
letter in the search box. So it's re-thrown as a `DOMException` named
`AbortError`, and `useAsync` recognises and ignores exactly that:

```tsx
.catch((err: unknown) => {
  // An abort is this hook's own doing, never something to show.
  if (err instanceof DOMException && err.name === 'AbortError') return
  ...
```

### Then the diagnostic probe

```ts
// fetch rejects identically for a server that is down, a request blocked
// by something in front of it, and a CORS refusal — and a blocked response
// cannot be read, so there is nothing in it to inspect. Asking a second,
// simpler question separates the cases: if /health answers, the API is
// reachable from this browser and it was *this* request that was stopped.
let reachable = false
try {
  const probe = await fetch(`${BASE}/health`, { method: 'GET' })
  reachable = probe.ok
} catch {
  reachable = false
}
```

This solves a genuinely nasty debugging problem. When a browser blocks a
response for CORS reasons, it hands your JavaScript a completely opaque
rejection — by design, so a page can't probe other sites by reading their error
messages. "Server is down", "DNS failed", and "CORS refused" are
indistinguishable from inside `fetch`.

So the client asks a **second, simpler question**: can I reach `/health` at all?

```python
# backend/app/main.py
@app.get("/health", tags=["meta"])
def health() -> dict[str, str]:
    """Reports the database separately, so a missing DATABASE_URL shows up as
    a degraded check rather than a container that will not start."""
    if not settings.database_configured:
        return {"status": "ok", "database": "not configured"}
    try:
        with get_engine().connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        return {"status": "degraded", "database": f"unreachable: {type(exc).__name__}"}
    return {"status": "ok", "database": "connected"}
```

`/health` is a plain GET with no auth header and no custom headers, so it
doesn't need a CORS preflight. The logic that follows:

| `/health` answers? | Diagnosis |
|---|---|
| **Yes** | The API is up and reachable from this browser. *This specific request* was blocked — almost always CORS (often a stale token making the browser send an `Authorization` header that the CORS config doesn't allow, which is why the message suggests signing out and back in). |
| **No** | The API is genuinely unreachable — down, wrong URL, or no network. |

Both branches log a developer-facing explanation and throw a user-facing one:

```ts
console.error(
  `[api] ${method} ${path} could not be sent.`,
  reachable
    ? 'The API answered /health, so it is up and this request was blocked ' +
        'on its way there — check the Network tab for a CORS message.'
    : 'The API did not answer /health either, so it is unreachable from here.',
  err,
)

if (!navigator.onLine) {
  throw new ApiError(0, 'You appear to be offline. Check your connection and try again.')
}

throw new ApiError(
  0,
  reachable
    ? 'The server is up, but this request was blocked before it arrived. ' +
        'Signing out and back in usually clears it.'
    : `Could not reach the API at ${BASE}.`,
)
```

`navigator.onLine` is checked first because "you're offline" is a complete and
actionable explanation, and it outranks any guess about CORS.

**`status: 0`** is the signal "this never reached the server". That's exactly
what `AuthProvider` keys on to *not* sign you out:

```tsx
if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
```

A `status: 0` isn't 401 or 403, so the session survives a tunnel.

---

## 6.8 The response

```ts
if (res.status === 204) return undefined as T

const text = await res.text()
const data = text ? JSON.parse(text) : null
```

**204 No Content** is returned by endpoints that succeed with nothing to say —
saving a bookmark, withdrawing a bid, marking notifications read. There is no
body, so `res.json()` would throw. Returning early avoids that.

That 204 is *why* several screens in this app update optimistically. `TuitionCard`:

```tsx
/**
 * Flip the bookmark immediately, then persist.
 *
 * The write is a 204 with nothing to read back, so waiting on it before
 * showing the result only exposed the round trip. If it fails it goes back.
 */
```

and `MyBids`:

```tsx
// Drop the row at once — the server returns 204, so a refetch would only
// confirm what is already known. The list is restored if the call fails.
```

Reading `.text()` first, then parsing, handles an empty-but-not-204 body without
crashing.

### Turning FastAPI errors into messages

```ts
if (!res.ok) {
  // FastAPI puts the message in `detail`; validation errors make it a list.
  const detail = data?.detail
  const message =
    typeof detail === 'string'
      ? detail
      : Array.isArray(detail)
        ? (detail[0]?.msg ?? 'Request failed')
        : `Request failed (${res.status})`
  throw new ApiError(res.status, message)
}
```

`res.ok` is `true` for 200–299.

FastAPI has two error shapes, and this handles both:

**1. `HTTPException` — a string.**

```python
raise HTTPException(
    status.HTTP_403_FORBIDDEN,
    "Tutor accounts need a verified institutional email. Please sign in "
    f"with your university address ending in {suffix} — for example, "
    "abc@sust.ac.bd. ...",
)
```

arrives as:

```json
{ "detail": "Tutor accounts need a verified institutional email. ..." }
```

**2. Pydantic validation failure — a list.**

```json
{
  "detail": [
    { "loc": ["body", "amount"], "msg": "ensure this value is greater than 500", "type": "..." }
  ]
}
```

so `detail[0]?.msg` pulls out the readable part. `?.` guards against an
unexpected shape; `?? 'Request failed'` is the final fallback.

The result: that long, carefully worded Python message in `auth.py` ends up
rendered verbatim under the login card, with no string-handling in between.

---

## 6.9 `api<T>` — the generic

```ts
export async function api<T>(path: string, options: Options = {}): Promise<T>
```

`T` is a placeholder for the response type, filled in at the call site:

```tsx
api<ApiMe>('/auth/me')                        // Promise<ApiMe>
api<ApiTuition[]>('/tuitions', { params })    // Promise<ApiTuition[]>
api<ApiToken>('/auth/google', { ... })        // Promise<ApiToken>
api(`/bids/${bidId}`, { method: 'DELETE' })   // Promise<unknown> — nothing to read
```

Now `data.full_name` autocompletes and `data.fullName` is a compile error.

**A warning worth internalising:** this is a *promise*, not a *proof*. The last
line is:

```ts
return data as T
```

`as` asserts; it does not check. If the backend changes `full_name` to `name`,
TypeScript will keep insisting `full_name` exists, and you'll find out at
runtime. That's the trade-off of hand-written API types.

This is why `src/shared/api/types.ts` opens with:

```ts
/**
 * Wire shapes, exactly as the API sends them (snake_case).
 *
 * Kept separate from shared/types.ts, which describes what the components
 * render. adapt.ts converts between the two — that is where raw numbers
 * become the display strings the cards were built around.
 */
```

**`snake_case` in `ApiX` types, `camelCase` in view types.** That naming
difference is a feature: when you see `t.bid_count` you know you're holding raw
API data, and when you see `tuition.bidCountLabel` you know you're holding
something `adapt.ts` prepared for display. Chapter 15 covers that boundary.

---

## 6.10 One more backend layer: rate limiting

`backend/app/main.py`:

```python
# Added before CORS, which means it runs *inside* it: Starlette treats the
# most recently added middleware as the outermost, so this ordering is what
# puts CORS headers on a 429. Without them a browser sees a network error
# instead of "slow down".
app.add_middleware(RateLimitMiddleware)
```

Worth knowing as a frontend developer, because it explains a failure mode you
might otherwise misdiagnose. A **429 Too Many Requests** without CORS headers is
indistinguishable, from the browser's side, from the API being down — you'd get
`status: 0` and "could not reach the API" instead of "slow down".

The ordering fix means a 429 arrives as a readable `ApiError(429, ...)` instead.

It's also the reason several frontend decisions exist:

- `useDebounced` on the search box — one request per pause, not per keystroke.
- `NotificationsProvider` being a provider rather than a hook — one poll instead
  of three.
- `usePoll` stopping while the tab is hidden.

Those aren't abstract politeness. They're staying under a real limit.

---

## 6.11 What a component actually writes

All of that complexity is invisible at the call site. Here is every form of
usage in the app:

```tsx
// GET
const me = await api<ApiMe>('/auth/me')

// GET with query params and cancellation
api<ApiTuition[]>('/tuitions', {
  signal,
  params: { area: areas, sort, limit: 30 },
})

// POST with a body
await api(`/tuitions/${raw.id}/bids`, {
  method: 'POST',
  body: { amount: value, message: message.trim() || null },
})

// POST with no body (an action)
await api(`/bids/${bidId}/${action}`, { method: 'POST' })

// PUT
const saved = await api<ApiTutorProfile>('/profiles/tutor', { method: 'PUT', body })

// DELETE
await api(`/bids/${bidId}`, { method: 'DELETE' })

// Fire and forget — the reader has already moved on
api(`/notifications/${id}/read`, { method: 'POST' }).catch(() => {})
```

That last line is a deliberate pattern, from `NotificationsProvider`:

```tsx
// Not awaited: the reader is already moving on, and the next load
// corrects it if this fails.
api(`/notifications/${id}/read`, { method: 'POST' }).catch(() => {})
```

The empty `.catch(() => {})` is not laziness — it's required. An unhandled
promise rejection logs a scary error in the console and, in some environments,
crashes the process. Attaching an empty catch says "I have considered this
failure and chosen to ignore it", which is exactly true here: the UI already
shows it as read, and the next poll will correct it if the write failed.

---

## 6.12 Why a wrapper, not `fetch` everywhere

Count what `api()` does that each call site would otherwise repeat:

1. Prefix the base URL.
2. Attach the auth token.
3. Set `Content-Type` when there's a body.
4. `JSON.stringify` the body.
5. Encode query params, including repeated keys for lists.
6. Handle 204.
7. Check `res.ok`.
8. Unwrap FastAPI's two `detail` shapes.
9. Throw a typed error carrying the status.
10. Distinguish aborts from failures.
11. Diagnose CORS vs unreachable.
12. Check offline.

With ~30 call sites, that's 12 decisions × 30 places to get wrong. Centralised,
it's 12 decisions in one file — and when you add a `X-Request-Id` header or
retry logic later, you add it once.

> **The general lesson:** put the boundary between your app and the outside
> world in exactly one file. That applies to HTTP here, and it's the same reason
> `adapt.ts` is the only place that formats API data for display.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **`fetch`** | The browser's HTTP function. Rejects only on *network* failure. |
| **`res.ok`** | True for status 200–299. You must check it yourself. |
| **`AbortController` / `AbortSignal`** | Cancel an in-flight request. |
| **`AbortError`** | The `DOMException` an aborted fetch throws. |
| **204 No Content** | Success with no body. `res.json()` would throw. |
| **Custom error class** | `class X extends Error` with extra fields. |
| **Conditional spread** | `...(cond ? { k: v } : {})` — optional object keys. |
| **`URLSearchParams.append`** | Repeat a key — how FastAPI receives a list. |
| **`import.meta.env.DEV`** | Vite's dev-vs-production boolean. |
| **`navigator.onLine`** | Browser's offline flag. |
| **`as T`** | An assertion, not a check. Trusts you about the response shape. |
| **snake_case / camelCase split** | Wire types vs view types; `adapt.ts` bridges them. |
| **Rate limiting (429)** | Server refusing excess requests. Shapes several frontend choices. |

Next: [7 — Data-fetching hooks](07-data-fetching-hooks.md)
