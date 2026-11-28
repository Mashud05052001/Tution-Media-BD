# 4 — Google login, end to end

> Frontend: `src/shared/pages/Login/Login.tsx`,
> `src/shared/auth/GoogleButton.tsx`, `src/shared/auth/AuthProvider.tsx`,
> `src/shared/api/client.ts`
> Backend: `app/routers/auth.py`, `app/google_auth.py`, `app/security.py`,
> `app/deps.py`, `app/schemas.py`

This is the feature you asked about first, and it's a good one to start with
because it touches **everything**: environment variables, a third-party script,
refs, effects, Context, `localStorage`, your Python API, JWTs, and routing.

Take it slowly. Everything after this chapter will feel easier.

---

## 4.0 The whole flow on one page

```
 ① Login page renders <GoogleButton>
        │
 ② GoogleButton loads https://accounts.google.com/gsi/client  (once, ever)
        │
 ③ google.accounts.id.initialize({ client_id, callback })
 ④ google.accounts.id.renderButton(hostDiv, {...})   ← Google draws in an iframe
        │
 ⑤ USER CLICKS → Google's own popup → user picks their account
        │
 ⑥ Google calls back: { credential: "<a signed JWT: the ID token>" }
        │
 ⑦ GoogleButton → onCredential(credential) → Login.withGoogle(credential)
        │
 ⑧ Login calls google(credential, role)   ← from useAuth()
        │
 ⑨ AuthProvider: POST /auth/google  { credential, role }
        │
        ▼ ─────────────────────── NETWORK ───────────────────────
 ⑩ FastAPI auth.py:
        verify_id_token(credential)
          → fetch Google's public keys
          → check signature, expiry, audience (= your client id), issuer
          → read sub, email, email_verified, name
        tutor? → email domain must end .ac.bd
        look up User by google_sub
          found    → issue token, is_new = False
          not found→ create User + profile row, is_new = True
        ◀── { access_token, token_type, role, user_id, is_new }
        ─────────────────────────────────────────────────────────
        │
 ⑪ AuthProvider.adopt(token):
        setToken(access_token)   → localStorage['tuitionbd.token']
        GET /auth/me             → full user record
        setUser(me)              → React state  → everything re-renders
        writeCachedUser(me)      → localStorage['tuitionbd.me']
        │
 ⑫ Login reads token.is_new:
        new      → /tutor/setup       or /guardian/post
        returning→ /tutor/tuitions    or /guardian/tuitions
        │
 ⑬ navigate(destination, { replace: true })
        │
 ⑭ Router matches /tutor/* → TutorLayout → useAuth() now has a user → renders
```

Now each step, with its code.

---

## 4.1 Step ① — the Login page

`src/shared/pages/Login/Login.tsx`, the whole file:

```tsx
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Landing from '@/shared/pages/Landing/Landing'
import { useAuth } from '@/shared/auth/AuthProvider'
import GoogleButton from '@/shared/auth/GoogleButton'
import { ApiError } from '@/shared/api/client'
import type { ApiRole } from '@/shared/api/types'
import { Family, GraduationCap } from '@/shared/components/Icon/Icon'
import './Login.css'

const ROLES: { id: ApiRole; Icon: (props: { className?: string }) => React.ReactElement; title: string }[] = [
  { id: 'guardian', Icon: Family, title: 'I am a guardian' },
  { id: 'tutor', Icon: GraduationCap, title: 'I am a tutor' },
]

/** Where each role lands once they are in. */
const HOME: Record<ApiRole, string> = {
  tutor: '/tutor/tuitions',
  guardian: '/guardian/tuitions',
}

/** A brand-new account starts on the task it signed up to do. */
const FIRST_STOP: Record<ApiRole, string> = {
  tutor: '/tutor/setup',
  guardian: '/guardian/post',
}

/**
 * Only the API knows whether an account was just created, so it says so on the
 * token. This used to be guessed from whether the returned role matched the one
 * the person picked — which is true for almost every returning user, so almost
 * everyone was sent to set-up instead of to their home page.
 */

export default function Login() {
  const { google } = useAuth()
  const navigate = useNavigate()

  // Guardians are the larger side of the marketplace and the less restricted,
  // so nobody is nudged toward the role that carries a requirement.
  const [role, setRole] = useState<ApiRole>('guardian')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  /**
   * One card for both cases. The role is sent every time but only ever used
   * for an account that does not exist yet — an existing one keeps the role it
   * has, which the API enforces rather than trusting what is asked for.
   */
  async function withGoogle(credential: string) {
    setError(null)
    setBusy(true)
    try {
      const token = await google(credential, role)
      const destination = token.is_new ? FIRST_STOP[token.role] : HOME[token.role]
      navigate(destination, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Landing />

      <div className="login">
        <Link className="login__scrim" to="/" aria-label="Close log in" />

        <div className="login__card" role="dialog" aria-modal="true" aria-labelledby="login-title">
          <Link className="login__close" to="/" aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="m6 6 12 12M18 6 6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </Link>

          <span className="login__mark" aria-hidden="true" />
          <h2 className="login__title" id="login-title">
            Log in to TuitionBD
          </h2>

          <fieldset className="login__roles">
            <legend className="sr-only">I am a</legend>
            {ROLES.map((option) => (
              <label key={option.id} className="login__role" htmlFor={`login-${option.id}`}>
                <input
                  type="radio"
                  name="role"
                  id={`login-${option.id}`}
                  className="login__roleInput"
                  checked={role === option.id}
                  onChange={() => setRole(option.id)}
                  disabled={busy}
                />
                <span className="login__roleIcon" aria-hidden="true">
                  <option.Icon />
                </span>
                <span className="login__roleTitle">{option.title}</span>
              </label>
            ))}
          </fieldset>

          {/* The only line that earns its place: without it a new tutor meets
              a refusal instead of a rule. Guardians have no requirement, so
              they are told nothing. */}
          {role === 'tutor' && (
            <p className="login__note">
              New tutors need a university email ending in <strong>.ac.bd</strong>
            </p>
          )}

          <div className="login__action">
            <GoogleButton onCredential={withGoogle} text="continue_with" disabled={busy} />
            {busy && (
              <p className="login__busy" role="status">
                <span className="login__spinner" aria-hidden="true" />
                Signing you in…
              </p>
            )}
          </div>

          {error && (
            <p className="login__error" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </>
  )
}
```

### Things to notice before moving on

**It renders the landing page underneath itself.**

```tsx
<>
  <Landing />
  <div className="login"> ... </div>
</>
```

The login card is a dialog floating over the marketing page, and it's a real
route (`/login`) rather than a toggled modal. The `login__scrim` is a `<Link to="/">`,
so clicking the dark background navigates back to the landing page. That is
cheaper than writing open/close state, and it means Back works.

**The role radios are controlled.**

```tsx
checked={role === option.id}
onChange={() => setRole(option.id)}
```

`checked` is driven by state, and `onChange` sets that state. In plain HTML a
radio manages itself; here React is the source of truth. If you write `checked`
*without* `onChange`, React will make the input permanently unchangeable and warn
you in the console. See chapter 9 for the full controlled-vs-uncontrolled story.

**`option.Icon` — a component passed as data.**

```tsx
const ROLES: { id: ApiRole; Icon: (...) => React.ReactElement; title: string }[] = [
  { id: 'guardian', Icon: Family, title: 'I am a guardian' },
  { id: 'tutor', Icon: GraduationCap, title: 'I am a tutor' },
]
...
<option.Icon />
```

Components are just functions, so they can be stored in arrays, passed as props,
and rendered later. The capital `I` in `Icon` is what makes `<option.Icon />`
render it instead of looking for an HTML tag. `BottomNav.tsx` uses the same
pattern for its tab icons.

**Three pieces of state, three jobs.**

| State | Job |
|---|---|
| `role` | Which radio is selected. |
| `error` | The message under the card, or `null` for none. |
| `busy` | A request is in flight — disables inputs, shows the spinner. |

The `busy` flag is worth a note. It's set `true` before the request and `false`
in `finally`, so it resets whether the call succeeded or threw:

```tsx
setBusy(true)
try {
  ...
} catch (err) {
  ...
} finally {
  setBusy(false)
}
```

Without `finally`, a failed login would leave the button disabled forever. This
exact `busy` + `try/catch/finally` shape repeats in `BidModal`, `PostTuition`,
`TuitionBids` and `TeachingProfile` — once you've read it here you've read it
everywhere.

---

## 4.2 Steps ②–⑥ — `GoogleButton`

This is the trickiest file in the app, because it's a bridge between React and a
third-party library that knows nothing about React.

`src/shared/auth/GoogleButton.tsx`, in full:

```tsx
import { useCallback, useEffect, useRef, useState } from 'react'
import './GoogleButton.css'

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client'
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

// Google renders into an iframe of a fixed pixel width and accepts only this
// range, so the container's width is clamped into it rather than passed raw.
const MIN_WIDTH = 200
const MAX_WIDTH = 400

interface CredentialResponse {
  credential?: string
}

interface Props {
  /** Receives the ID token Google signs. The backend verifies it. */
  onCredential: (credential: string) => void
  /** Google renders the wording itself, from its own translations. */
  text?: 'signin_with' | 'signup_with' | 'continue_with'
  disabled?: boolean
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (response: CredentialResponse) => void
            ux_mode?: 'popup' | 'redirect'
          }) => void
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void
        }
      }
    }
  }
}

/** Loads Google's script once, however many buttons ask for it. */
let loading: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Could not load Google sign-in'))
    document.head.appendChild(script)
  })
  return loading
}

/**
 * Google's own rendered button. It hands back an ID token, which is the only
 * thing we forward — the backend decides who that token belongs to and
 * whether they are allowed in, so nothing here is worth tampering with.
 */
export default function GoogleButton({ onCredential, text = 'continue_with', disabled }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  // Google calls back from outside React, so the latest handler lives in a ref
  // rather than re-initialising the library on every render.
  const handler = useRef(onCredential)
  handler.current = onCredential

  const draw = useCallback(() => {
    const parent = host.current
    if (!parent || !window.google) return

    // The card is 400px at most and narrower than that on a phone; a button
    // wider than its container would spill out of the card.
    const available = parent.clientWidth || MIN_WIDTH
    const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, available)))

    // renderButton appends, so a redraw would stack a second button.
    parent.replaceChildren()
    window.google.accounts.id.renderButton(parent, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text,
      shape: 'rectangular',
      logo_alignment: 'center',
      width,
    })
  }, [text])

  useEffect(() => {
    if (!CLIENT_ID || !host.current) return
    let cancelled = false

    loadScript()
      .then(() => {
        if (cancelled || !host.current || !window.google) return
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => {
            if (response.credential) handler.current(response.credential)
          },
        })
        draw()
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [draw])

  // Rotating a phone changes the card's width, and the iframe does not reflow
  // on its own — it has to be drawn again at the new size.
  useEffect(() => {
    const parent = host.current
    if (!CLIENT_ID || !parent || typeof ResizeObserver === 'undefined') return

    let last = parent.clientWidth
    const observer = new ResizeObserver(() => {
      const next = parent.clientWidth
      // Ignore sub-pixel churn; only a real size change is worth a redraw.
      if (Math.abs(next - last) < 8) return
      last = next
      draw()
    })
    observer.observe(parent)
    return () => observer.disconnect()
  }, [draw])

  if (!CLIENT_ID) {
    // Google is the only way in, so a missing client id leaves the card with
    // nothing on it. Say so on screen rather than only in the console — and
    // note that this branch is what survives minification when the variable
    // is unset, since everything above becomes unreachable.
    console.error(
      'VITE_GOOGLE_CLIENT_ID is not set. Sign-in cannot work: set it where the ' +
        'bundle is built and redeploy, since Vite inlines it at build time.',
    )
    return <p className="gbtn__failed">Sign-in is not configured on this deployment.</p>
  }

  if (failed) {
    return <p className="gbtn__failed">Google sign-in could not load. Check your connection.</p>
  }

  return <div className={`gbtn${disabled ? ' is-disabled' : ''}`} ref={host} />
}
```

Now let's take it apart.

### `import.meta.env.VITE_GOOGLE_CLIENT_ID`

```tsx
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
```

`import.meta.env` is Vite's environment object. Only variables prefixed
`VITE_` are exposed to browser code — that prefix is a deliberate safety fence,
so you can't leak a database password by accident.

**This is replaced at build time, not read at runtime.** Vite literally
substitutes the string into the bundle. `.env.example` spells this out:

```
# The API this build talks to. Vite inlines it at build time, so it must be
# set wherever the bundle is built (locally, and in the Vercel project).
VITE_API_URL=https://tutionmedia-backend.fastapicloud.dev

# The OAuth client id for the "Sign in with Google" button. Public by design
# — it identifies the app, and the backend verifies the token Google signs.
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
```

Two consequences you will hit in practice:

1. **Changing `.env` requires restarting `npm run dev`.** Hot reload won't do it.
2. **Setting it on the server does nothing.** It must be set where the build
   runs — your machine, or Vercel's build environment.

And note "public by design". The client id identifies your app to Google; it is
visible in the bundle and that is fine. What is *not* public is the JWT secret,
and that lives only on the backend (§4.5).

### `declare global { interface Window { google?: ... } }`

Google's script attaches itself to `window.google`. TypeScript doesn't know
that, so `window.google` would be a compile error.

`declare global` **extends an existing global type**. The `interface Window`
here is merged into the browser's built-in `Window` type. Afterwards
`window.google` type-checks, with exactly the two methods this file uses:
`initialize` and `renderButton`.

It's optional (`google?`) because it genuinely isn't there until the script
loads — which is what forces every use site to check first.

This is purely a type declaration. It emits no JavaScript.

### `loadScript()` — a module-level promise, on purpose

```tsx
/** Loads Google's script once, however many buttons ask for it. */
let loading: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (loading) return loading
  loading = new Promise((resolve, reject) => { ... })
  return loading
}
```

`loading` is declared **outside the component**, at module scope. That means
there is exactly one of it for the whole page, no matter how many
`<GoogleButton>`s render or how many times they re-render.

The pattern — "if I've started, hand back the same promise" — is called
**memoising a promise**, and it guarantees:

- The `<script>` tag is added to `<head>` once.
- Two buttons mounting simultaneously both `await` the same load.
- React StrictMode's deliberate double-mount in development doesn't load it
  twice.

Inside:

```tsx
if (window.google?.accounts?.id) {
  resolve()
  return
}
```

If the script somehow already loaded, resolve immediately. `?.` is **optional
chaining** — `a?.b` gives `undefined` instead of throwing when `a` is
null/undefined. Here it safely checks three levels deep in one expression.

```tsx
const script = document.createElement('script')
script.src = SCRIPT_SRC
script.async = true
script.defer = true
script.onload = () => resolve()
script.onerror = () => reject(new Error('Could not load Google sign-in'))
document.head.appendChild(script)
```

Plain DOM manipulation. This is one of the rare places it's correct: you're
adding a `<script>` to `<head>`, which is outside React's tree entirely.

### `useRef` — two completely different uses in one file

`useRef` returns an object `{ current: ... }` that **survives re-renders but
never triggers one**. Both properties matter, and this file uses it for two
distinct purposes.

**Use 1 — a handle on a DOM node:**

```tsx
const host = useRef<HTMLDivElement>(null)
...
return <div className={`gbtn${disabled ? ' is-disabled' : ''}`} ref={host} />
```

Passing a ref to a DOM element's `ref` prop makes React assign the real element
to `host.current` after mount. Now `host.current` is the actual `<div>`, and you
can hand it to Google:

```tsx
window.google.accounts.id.renderButton(parent, { ... })
```

Google draws its button — in an iframe — **inside that div**. React doesn't
manage those children; Google does. The div is the agreed boundary.

**Use 2 — holding the latest value of something, without re-subscribing:**

```tsx
// Google calls back from outside React, so the latest handler lives in a ref
// rather than re-initialising the library on every render.
const handler = useRef(onCredential)
handler.current = onCredential
```

This is the subtle one. Here's the problem it solves:

`Login` re-creates `withGoogle` on every render (it's a function declared inside
the component body). So the `onCredential` prop is a *different function object*
each time, even though it does the same thing.

Google's `initialize({ callback })` is called once, and Google holds onto
whatever function you gave it forever. If we passed `onCredential` directly,
Google would be holding the version from the very first render — a **stale
closure**. It would capture the `role` value from that first render, so changing
the radio before signing in would send the wrong role.

The fix: give Google a wrapper that reads through the ref at call time.

```tsx
callback: (response) => {
  if (response.credential) handler.current(response.credential)
},
```

`handler.current` is re-assigned on every render (that bare line in the
component body), so whenever Google eventually calls back, it reaches the
*current* `withGoogle`. One stable callback, always-fresh behaviour.

> **Remember this pattern.** It's the standard way to bridge React to any
> callback-holding external library. `usePoll` in `src/shared/api/hooks.ts` uses
> exactly the same trick for its interval, and chapter 7 points it out again.

### `useEffect` — doing things outside of rendering

A component's job is to return JSX. It must not, during that, touch the DOM,
start network requests, or set timers — React may call it more than once, or
throw the result away.

**`useEffect` is the escape hatch: code that runs *after* React has rendered.**

```tsx
useEffect(() => {
  // the effect: runs after render
  return () => {
    // the cleanup: runs before the next effect, and on unmount
  }
}, [dependencies])
```

The dependency array controls when it re-runs:

| Array | Behaviour |
|---|---|
| `[]` | After the first render only. |
| `[a, b]` | After the first render, and again whenever `a` or `b` changes. |
| *omitted* | After **every** render. Almost always a bug. |

Now the first effect:

```tsx
useEffect(() => {
  if (!CLIENT_ID || !host.current) return
  let cancelled = false

  loadScript()
    .then(() => {
      if (cancelled || !host.current || !window.google) return
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: (response) => {
          if (response.credential) handler.current(response.credential)
        },
      })
      draw()
    })
    .catch(() => {
      if (!cancelled) setFailed(true)
    })

  return () => {
    cancelled = true
  }
}, [draw])
```

The `cancelled` flag is the important idea and it appears all over this codebase.

The problem: `loadScript()` is asynchronous. Suppose the user navigates away
from `/login` while the script is still downloading. The component unmounts. The
promise then resolves and tries to call `setFailed(true)` or `draw()` — on a
component that no longer exists.

The solution is a **closure variable** plus the cleanup function:

1. `let cancelled = false` — a variable the effect's callbacks can see (that's
   what a closure is: an inner function keeping access to its outer scope).
2. Return a cleanup function that sets `cancelled = true`.
3. React calls that cleanup on unmount.
4. The late-arriving `.then()` checks `cancelled` and bails out.

The same pattern appears in `AuthProvider.tsx` (§4.4). Note the comparison: in
`useAsync` (chapter 7) the same job is done with an `AbortController`, which is
better still because it actually *cancels the HTTP request* rather than just
ignoring the answer. Here there's no request to abort, so a flag is the right
tool.

### `useCallback` — a function that keeps its identity

```tsx
const draw = useCallback(() => {
  const parent = host.current
  if (!parent || !window.google) return

  const available = parent.clientWidth || MIN_WIDTH
  const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, available)))

  parent.replaceChildren()
  window.google.accounts.id.renderButton(parent, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text,
    shape: 'rectangular',
    logo_alignment: 'center',
    width,
  })
}, [text])
```

A function declared in a component body is a brand-new object every render.
`useCallback(fn, deps)` returns the **same function object** across renders,
until one of `deps` changes.

Why it matters here: `draw` is in both effects' dependency arrays. If `draw` were
a fresh object each render, `[draw]` would differ each render, and both effects
would tear down and re-run constantly — re-initialising Google's library and
re-creating the ResizeObserver on every keystroke elsewhere on the page.

`[text]` is the dependency because `draw` reads `text`. If the parent changed
`text` from `continue_with` to `signin_with`, we genuinely do want a new `draw`
and a redraw.

> **Rule:** `useCallback`'s dependency array must list every value from outside
> the function that the function uses. The linter enforces this. Leaving one out
> gives you a stale closure — the function remembering an old value.

Two details inside `draw`:

```tsx
const available = parent.clientWidth || MIN_WIDTH
const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, available)))
```

`clientWidth` is 0 before layout, so `|| MIN_WIDTH` guards that. Then
`Math.min(MAX, Math.max(MIN, x))` is the standard **clamp** idiom: pin a number
between two bounds.

```tsx
parent.replaceChildren()
```

`renderButton` *appends*. Call it twice and you have two buttons. `replaceChildren()`
with no arguments empties the element first.

### The second effect — `ResizeObserver`

```tsx
useEffect(() => {
  const parent = host.current
  if (!CLIENT_ID || !parent || typeof ResizeObserver === 'undefined') return

  let last = parent.clientWidth
  const observer = new ResizeObserver(() => {
    const next = parent.clientWidth
    // Ignore sub-pixel churn; only a real size change is worth a redraw.
    if (Math.abs(next - last) < 8) return
    last = next
    draw()
  })
  observer.observe(parent)
  return () => observer.disconnect()
}, [draw])
```

Google renders into an iframe at a **fixed pixel width**. Rotate a phone and the
card changes width, but the iframe doesn't reflow — so the button must be drawn
again.

`ResizeObserver` is a browser API that fires when an element's size changes.
The `< 8` guard stops sub-pixel jitter from triggering constant redraws.

`return () => observer.disconnect()` is the cleanup. **Every subscription you
create in an effect must be undone in its cleanup** — observers, event
listeners, intervals, timeouts. Otherwise they keep firing after the component
is gone, which is a memory leak.

### The three return paths

```tsx
if (!CLIENT_ID) {
  console.error('VITE_GOOGLE_CLIENT_ID is not set. ...')
  return <p className="gbtn__failed">Sign-in is not configured on this deployment.</p>
}

if (failed) {
  return <p className="gbtn__failed">Google sign-in could not load. Check your connection.</p>
}

return <div className={`gbtn${disabled ? ' is-disabled' : ''}`} ref={host} />
```

Misconfiguration and network failure get different messages, because they need
different fixes — one is yours, one is the user's. And both come *after* the
hooks, respecting the rules of hooks from chapter 2.

---

## 4.3 Step ⑥ — what the credential actually is

When the user finishes picking their Google account, Google calls your callback
with:

```js
{ credential: "eyJhbGciOiJSUzI1NiIsImtpZCI6IjgzM..." }
```

That is a **JWT (JSON Web Token)** — specifically a Google **ID token**. Three
base64 chunks separated by dots:

```
header.payload.signature
```

- **header** — which algorithm (`RS256`) and which key (`kid`).
- **payload** — the claims. For a Google ID token:
  ```json
  {
    "iss": "https://accounts.google.com",
    "aud": "your-client-id.apps.googleusercontent.com",
    "sub": "118273645019283746501",
    "email": "rahman@sust.ac.bd",
    "email_verified": true,
    "name": "Rahman Shadik",
    "iat": 1727654321,
    "exp": 1727657921
  }
  ```
- **signature** — Google's cryptographic signature over the first two parts.

**A JWT is not encrypted.** Anyone can read the payload. What they *cannot* do
is change it, because changing a byte invalidates the signature, and only Google
holds the private key.

That's why this comment in `GoogleButton.tsx` is accurate:

```
It hands back an ID token, which is the only thing we forward — the backend
decides who that token belongs to and whether they are allowed in, so nothing
here is worth tampering with.
```

The frontend is a courier. It carries a sealed envelope it cannot forge.

---

## 4.4 Steps ⑧–⑪ — `AuthProvider` talks to your API

Chapter 5 covers this file as a whole. For now, just the login path.

`Login` calls:

```tsx
const token = await google(credential, role)
```

Where does `google` come from? `const { google } = useAuth()`. And `useAuth`
returns the value from `AuthProvider`:

```tsx
const google = useCallback(
  (credential: string, role?: ApiRole) =>
    api<ApiToken>('/auth/google', {
      method: 'POST',
      body: role ? { credential, role } : { credential },
    }).then(adopt),
  [adopt],
)
```

So: `POST /auth/google` with a JSON body of `{ credential, role }`, then hand
the response to `adopt`.

```tsx
const adopt = useCallback(async (token: ApiToken): Promise<ApiToken> => {
  setToken(token.access_token)
  const me = await api<ApiMe>('/auth/me')
  setUser(me)
  writeCachedUser(me)
  return token
}, [])
```

Four steps, in a meaningful order:

1. `setToken(token.access_token)` — writes it to `localStorage`. From this
   instant, every call through `api()` attaches it (chapter 6). **This must
   happen first**, because step 2 needs it.
2. `await api<ApiMe>('/auth/me')` — ask the API who that token belongs to. The
   login response carries `role` and `user_id`, but not the name, phone or
   email that the top bar renders.
3. `setUser(me)` — React state. **This is the moment the whole app changes.**
   Every component calling `useAuth()` re-renders; the layouts stop redirecting
   to `/login`.
4. `writeCachedUser(me)` — store the user in `localStorage` too, so the next
   page load can render immediately without waiting on `/auth/me`.

`return token` is deliberate, and the comment above the interface explains why:

```ts
/** Exchanges a Google ID token for a session — the only way in. `role` is
 *  used only when the token belongs to no account yet. Resolves with the
 *  whole token, so the caller can tell a brand-new account from a return
 *  visit rather than having to infer it. */
google: (credential: string, role?: ApiRole) => Promise<ApiToken>
```

Which `Login` then uses:

```tsx
const destination = token.is_new ? FIRST_STOP[token.role] : HOME[token.role]
navigate(destination, { replace: true })
```

Note the comment in `Login.tsx` about why `is_new` exists at all:

> This used to be guessed from whether the returned role matched the one the
> person picked — which is true for almost every returning user, so almost
> everyone was sent to set-up instead of to their home page.

A good lesson: when the client can only *guess* at something the server
*knows*, put it in the response.

And note `token.role`, not the local `role` state. A returning tutor who idly
clicked "I am a guardian" is still a tutor, and the destination follows what the
API actually returned.

---

## 4.5 Step ⑩ — the backend side

Here is where the token is actually believed or rejected. `backend/app/routers/auth.py`:

```python
@router.post("/google", response_model=TokenOut)
def google_sign_in(body: GoogleSignIn, db: DbSession) -> TokenOut:
    """Sign in, or sign up, with a Google ID token.

    Accounts are keyed on Google's stable `sub` rather than on the email
    address, because an address can be reassigned between people while the
    `sub` cannot.
    """
    if not settings.google_configured:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Google sign-in is not configured on this deployment",
        )

    try:
        identity = verify_id_token(body.credential)
    except GoogleAuthError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(exc)) from exc

    if not identity.email_verified:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "That Google account's email address is not verified",
        )

    user = db.scalar(select(User).where(User.google_sub == identity.sub))

    if user is not None:
        # Re-checked on every sign-in, not just at signup, so a tutor who
        # moves off their university address stops qualifying.
        if user.role is Role.tutor:
            _require_institutional_email(identity.email)
        # Keep the address current — people do change them at Google.
        user.email = identity.email
        db.commit()
        return _issue(user)

    if body.role is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            "No account for that Google address — sign up first",
        )

    if body.role is Role.tutor:
        _require_institutional_email(identity.email)

    user = User(
        full_name=identity.name or identity.email.split("@")[0],
        role=body.role,
        email=identity.email,
        google_sub=identity.sub,
    )
    db.add(user)
    db.flush()  # assigns user.id before the profile row references it
    db.add(_profile_for(user))
    db.commit()

    log.info("google signup: user=%s role=%s", user.id, user.role.value)
    return _issue(user, is_new=True)
```

The request body it expects, from `backend/app/schemas.py`:

```python
class GoogleSignIn(BaseModel):
    """What the "Sign in with Google" button hands back.

    `credential` is the ID token Google signed. `role` is only consulted when
    the token belongs to nobody yet, since an existing account's role is not
    the caller's to change.
    """

    credential: str
    role: Role | None = None
```

That maps exactly onto what your frontend sends:

```tsx
body: role ? { credential, role } : { credential },
```

### Verifying the signature

`backend/app/google_auth.py`:

```python
def verify_id_token(credential: str) -> GoogleIdentity:
    """Check Google's signature and that the token was issued for this app."""
    settings = get_settings()
    if not settings.google_client_id:
        raise GoogleAuthError("Google sign-in is not configured on this deployment")

    try:
        key = _client().get_signing_key_from_jwt(credential).key
        claims = jwt.decode(
            credential,
            key,
            algorithms=["RS256"],
            # A token minted for someone else's app must not work here.
            audience=settings.google_client_id,
            options={"require": ["exp", "iat", "aud", "iss", "sub"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise GoogleAuthError("That Google sign-in has expired — try again") from exc
    except jwt.InvalidAudienceError as exc:
        raise GoogleAuthError("That Google sign-in was issued for a different app") from exc
    except (jwt.PyJWTError, Exception) as exc:  # noqa: BLE001 - network errors too
        if isinstance(exc, GoogleAuthError):
            raise
        raise GoogleAuthError("Could not verify that Google sign-in") from exc

    if claims.get("iss") not in GOOGLE_ISSUERS:
        raise GoogleAuthError("That token was not issued by Google")

    email = (claims.get("email") or "").strip().lower()
    if not email:
        raise GoogleAuthError("That Google account has no email address")

    return GoogleIdentity(
        sub=str(claims["sub"]),
        email=email,
        email_verified=bool(claims.get("email_verified")),
        name=(claims.get("name") or "").strip() or None,
    )
```

Four separate checks, each closing a specific hole:

| Check | Attack it stops |
|---|---|
| **Signature** against Google's published keys | Someone hand-writing a JSON payload claiming to be you. |
| **`audience` = your client id** | Someone taking a real Google token issued for *a different app* and replaying it here. |
| **`iss` in `GOOGLE_ISSUERS`** | A token signed by someone else entirely. |
| **`exp` required and checked** | Replaying a token captured weeks ago. |

The keys come from Google, live:

```python
# Google publishes the public halves of its signing keys here and rotates them,
# so the client refetches rather than pinning. It caches between calls.
GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}
```

**Notice what is absent: your frontend's opinion.** It sent `role`, and the
backend consults it only when creating a new account. It did not send an email
or a name — those come out of the signed token. That is the whole point of the
design, and it's why the file's docstring says:

> Anything the client claims outside that token is ignored, which is why the
> institutional email rule below is enforced on the address inside the token
> rather than on anything the frontend sends.

### The `.ac.bd` rule

Your `Login.tsx` shows this line when the tutor radio is picked:

```tsx
{role === 'tutor' && (
  <p className="login__note">
    New tutors need a university email ending in <strong>.ac.bd</strong>
  </p>
)}
```

That is **courtesy, not enforcement**. The real rule:

```python
def is_institutional_email(email: str) -> bool:
    """True for an address at a Bangladeshi academic domain.

    Tutors sign in with a university address so a guardian knows the person is
    a real student. The check is on the domain, not the whole string, so
    `someone@ac.bd.example.com` cannot slip through by ending with the right
    letters somewhere else.
    """
    suffix = get_settings().tutor_email_suffix.lower()
    if "@" not in email:
        return False
    domain = email.rsplit("@", 1)[-1].strip().lower().rstrip(".")
    return domain.endswith(suffix)
```

```python
def _require_institutional_email(email: str) -> None:
    """Tutors must sign in with a university address.

    Enforced here rather than in the browser: the check is on the address
    inside the token Google signed, so a caller cannot choose what it sees.
    """
    if not is_institutional_email(email):
        suffix = settings.tutor_email_suffix
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Tutor accounts need a verified institutional email. ...",
        )
```

That 403 travels back to the browser, where `client.ts` turns it into an
`ApiError`, and `Login`'s `catch` puts it on screen:

```tsx
catch (err) {
  setError(err instanceof ApiError ? err.message : 'Could not reach the server')
}
```

This is the **general shape of this whole application**, and it's worth saying
once, loudly:

> **The frontend's job is to make the right thing easy. The backend's job is to
> make the wrong thing impossible.**
>
> Never move a rule from the server to the browser. Anyone can open DevTools,
> edit your state, or just `curl` your API directly.

### Keyed on `sub`, not email

```python
user = db.scalar(select(User).where(User.google_sub == identity.sub))
```

Google's `sub` is a permanent, unique id for that Google account. Email
addresses can be changed, or released and reassigned by a university to a
different student. Keying on `sub` means the account follows the person.

But the email is refreshed each sign-in, so it doesn't go stale:

```python
user.email = identity.email
db.commit()
```

### Issuing *your own* token

Google's token proved identity. From here on, the app uses its own session
token:

```python
def _issue(user: User, *, is_new: bool = False) -> TokenOut:
    return TokenOut(
        access_token=create_access_token(user.id, user.role.value),
        role=user.role,
        user_id=user.id,
        is_new=is_new,
    )
```

`backend/app/security.py`:

```python
ALGORITHM = "HS256"
TOKEN_TTL = timedelta(days=30)


def create_access_token(user_id: int, role: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + TOKEN_TTL).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)
```

A second JWT — yours this time, signed with `settings.jwt_secret`, valid 30 days.

| | Google's ID token | Your access token |
|---|---|---|
| Signed by | Google (`RS256`, private key) | You (`HS256`, `JWT_SECRET`) |
| Says | "this is Google account `sub`" | "this is user #42, a tutor" |
| Lifetime | minutes | 30 days |
| Used | once, at sign-in | on every request after |
| Stored | nowhere | `localStorage['tuitionbd.token']` |

Why swap? Because re-verifying a Google token on every request would mean a
network call to Google on every API call, Google's tokens expire in minutes, and
your token can carry *your* concepts — `user_id`, `role` — which Google knows
nothing about.

And why `is_new` is on the response and not inferred — the schema says it
plainly:

```python
class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: Role
    user_id: int
    # True only on the response that created the account. The client uses it to
    # send a genuinely new person to set-up and everyone else to their own home
    # page — a question only the API can answer, since it is the one that knows
    # whether the row already existed.
    is_new: bool = False
```

Your `src/shared/api/types.ts` mirrors it exactly:

```ts
export interface ApiToken {
  access_token: string
  token_type: string
  role: ApiRole
  user_id: number
  /** True only when this response created the account. */
  is_new: boolean
}
```

Keeping those two in sync by hand is the cost of not generating types from
OpenAPI. Worth knowing: FastAPI publishes a schema at `/openapi.json`, so this
*could* be automated later.

### Every later request

`backend/app/deps.py`:

```python
bearer = HTTPBearer(auto_error=False)

def current_user(
    db: DbSession,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")

    payload = decode_access_token(creds.credentials)
    if payload is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")

    user = _load_user(db, int(payload["sub"]))
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User no longer exists")
    return user
```

`HTTPBearer` reads the `Authorization: Bearer <token>` header — the exact header
your `client.ts` attaches:

```tsx
headers: {
  ...(body ? { 'Content-Type': 'application/json' } : {}),
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
},
```

And role enforcement is one dependency away:

```python
def current_tutor(user: CurrentUser) -> TutorProfile:
    if user.role is not Role.tutor:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tutors only")
    if user.tutor is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tutor profile missing")
    return user.tutor
```

So `TutorLayout`'s `if (user.role !== 'tutor') return <Navigate .../>` and the
API's `"Tutors only"` are saying the same thing at two different layers. The
frontend one prevents a confusing screen; the backend one prevents an actual
breach.

### And the browser's CORS question

One more backend piece that explains a class of frontend error. `backend/app/main.py`:

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    # Every endpoint authenticates from an Authorization header, never a
    # cookie, so credentialed requests are not needed. ...
    allow_credentials=not _allow_any_origin,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

Your frontend runs on one origin (`localhost:5173`, or your Vercel domain) and
your API on another. Browsers block cross-origin requests unless the server
explicitly permits them — that's **CORS**. If `allow_origins` doesn't include
your frontend's URL, every request fails with a message that looks like the API
is down.

Your `client.ts` has a clever diagnostic for exactly this, which chapter 6 goes
through:

```tsx
// fetch rejects identically for a server that is down, a request blocked
// by something in front of it, and a CORS refusal ...
const probe = await fetch(`${BASE}/health`, { method: 'GET' })
```

And `/health` is a real endpoint in `main.py`, which is why that probe works:

```python
@app.get("/health", tags=["meta"])
def health() -> dict[str, str]:
    ...
```

---

## 4.6 Trace it once more, with the role radio

Say a new tutor signs in.

1. `/login` renders. `role` state = `'guardian'` (the default).
2. They click "I am a tutor" → `setRole('tutor')` → re-render → the `.ac.bd`
   note appears.
3. `GoogleButton` **does not re-initialise.** Its effect depends on `[draw]`,
   `draw` depends on `[text]`, and `text` didn't change. The `handler` ref was
   quietly updated to the newest `withGoogle` — which now closes over
   `role === 'tutor'`.
4. They click Google's button. Popup, account picked.
5. Google calls the stable callback → `handler.current(credential)` →
   `withGoogle(credential)` **with the current role**.
6. `setBusy(true)` — radios disable, spinner shows.
7. `POST /auth/google { credential, role: 'tutor' }`.
8. Backend verifies the Google signature, extracts `rahman@sust.ac.bd`, finds no
   `User` with that `sub`, sees `role = tutor`, checks the domain ends `.ac.bd` —
   it does — creates `User` + `TutorProfile`, returns
   `{ access_token, role: 'tutor', user_id: 42, is_new: true }`.
9. `adopt`: token → `localStorage`; `GET /auth/me`; `setUser(me)`.
10. `setUser` re-renders every consumer of `AuthProvider`.
11. `Login` reads `is_new: true` → `FIRST_STOP['tutor']` → `/tutor/setup`.
12. `navigate('/tutor/setup', { replace: true })`.
13. Router matches `/tutor` → `TutorLayout`. `useAuth()` now returns a tutor, so
    no redirect. `lazy` fetches the `TeachingProfile` chunk; the inner
    `Suspense` covers the gap.
14. `finally { setBusy(false) }` runs — on a component that's unmounting, which
    React handles fine.

Had it been a Gmail address instead, step 8 would raise 403 with the long
explanatory message, `client.ts` would throw `ApiError(403, "Tutor accounts need
a verified institutional email…")`, and step 11 would be `setError(err.message)`
rendering it under the card.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **`import.meta.env.VITE_*`** | Vite env var, **inlined at build time**. Must be set where you build. |
| **`declare global`** | TypeScript: extend a built-in global type like `Window`. |
| **Memoised promise** | Module-level `let p` so an async setup runs once ever. |
| **`useRef`** | `{ current }` box that survives renders without causing them. |
| **Ref as DOM handle** | `<div ref={host} />` → `host.current` is the real element. |
| **Ref as latest-value box** | `handler.current = fn` so external callbacks never go stale. |
| **Stale closure** | A function remembering values from an old render. |
| **`useEffect`** | Run code after render. Returns an optional cleanup. |
| **Dependency array** | `[]` = once, `[a]` = when `a` changes, omitted = every render. |
| **Cleanup function** | Undo subscriptions/timers. Runs on unmount and before re-runs. |
| **`cancelled` flag** | Closure boolean so a late promise doesn't touch a dead component. |
| **`useCallback`** | Keep a function's identity stable across renders. |
| **`ResizeObserver`** | Browser API firing on element size change. |
| **JWT** | Signed, readable-but-unforgeable token: `header.payload.signature`. |
| **ID token** | Google's JWT proving who signed in. Short-lived, used once. |
| **Access token** | *Your* JWT, 30 days, sent as `Authorization: Bearer`. |
| **`sub`** | "Subject" — the stable user id inside a JWT. |
| **`aud`** | "Audience" — which app the token was minted for. |
| **CORS** | Browser rule requiring a server to opt in to cross-origin requests. |

Next: [5 — Auth context and route guards](05-auth-context-and-guards.md)
