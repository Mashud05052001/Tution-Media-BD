# 16 — Glossary and quick reference

Everything the tutorial introduced, in one place. Each entry says what it is and
where in your code to look at it.

---

## React core

**Component** — a function returning JSX. Must be Capitalised in JSX, or React
looks for an HTML element of that name. → `EmptyState.tsx`

**JSX** — HTML-looking syntax compiled to `React.createElement` calls. Not HTML:
`className`, `htmlFor`, self-closing tags, `{}` for JavaScript.

**Props** — read-only inputs from the parent. One-way: parent → child. →
`TuitionCard.tsx`

**State** — a component's own memory. Changing it re-renders. → `useState` in
`SubjectPicker.tsx`

**Re-render** — React calls your function again and diffs the result against the
DOM. Every `const` inside recalculates.

**Derived value** — computed during render from state/props instead of stored. →
`activeCount` in `FindTuitions.tsx`

**Immutability** — replace objects/arrays, never mutate. React compares by
reference, so `push` is invisible to it. → `{ ...t, saved }`

**`key`** — stable per-item identity in a list. Never the index when items can
move or be removed. → `key={id}` in `PostTuition.tsx`. Changing a `key` **resets**
a component → `<Conversation key={openId}>` in `Messages.tsx`

**Lifting state up** — parent owns the state, child gets a callback prop. →
`FilterPanel` / `FindTuitions`

**Controlled component** — its value comes from the parent's state. →
`Tabs.tsx`, `BidModal.tsx`

**Fragment `<>...</>`** — group elements without adding a DOM node. →
`BidPreview.tsx`

**`children`** — the special prop holding what's between the tags. →
`AuthProvider`, `BidRow` in `MyBids.tsx`

**Composition** — a shell component with a `children` slot instead of a
`variant` prop. → `BidRow`

---

## Hooks

**The two rules:** top level only (no `if`/loop/after a `return`), and only from
components or other hooks. React tracks hooks by call order.

| Hook | What it does | In your code |
|---|---|---|
| `useState` | `[value, setValue]` | everywhere |
| `useEffect` | run after render; optional cleanup | `GoogleButton`, `AuthProvider`, `Messages` |
| `useRef` | `{current}` that survives renders without causing one | `GoogleButton`, `PostTuition`, `useAsync` |
| `useCallback` | keep a function's identity stable | every `useAsync` call site |
| `useMemo` | cache a computed value | `FindTuitions`, every Context value |
| `useContext` | read the nearest Provider | inside `useAuth` / `useNotifications` |
| `useParams` | route params (always strings) | `BidPreview`, `TuitionBids`, `Messages` |
| `useNavigate` | navigate from code | `Login`, `BidModal`, `PostTuition` |
| `useSearchParams` | `useState` for `?query` | `MyBids` |
| `useLocation` | `pathname` / `search` / `hash` | `MyBids`, `TopBar` |
| `useAuth` | yours — the session | layouts, `TopBar`, `Login` |
| `useNotifications` | yours — the bell | `TopBar`, `BottomNav`, `MyTuitions` |
| `useAsync` | yours — fetch + cache + abort | every data screen |
| `useDebounced` | yours — settle a value | `FindTuitions` search |
| `usePoll` | yours — timer, paused when hidden | `Messages`, `MyBids`, `NotificationsProvider` |

**Dependency array** — `[]` once, `[a]` when `a` changes, omitted every render.
Must list every outside value the callback uses, or you get a **stale closure**.

**Cleanup function** — returned from `useEffect`. Runs on unmount and before the
next run. Undo every subscription, timer and listener. → `usePoll`

**Lazy initial state** — `useState(() => expensive())` runs once, not per render.
→ `AuthProvider`, `HiredBanner`, `useAsync`

**State setters are stable** — `setX` never changes identity; never a needed
dependency.

**Custom hook** — a function named `use*` that calls other hooks. → `useAuth`

---

## Context

**Context** — a value broadcast from a Provider to any descendant, skipping
intermediate components (**prop drilling**).

**Three parts** — `createContext(default)`, `<Ctx.Provider value={v}>`,
`useContext(Ctx)`.

**Compared by reference** — always `useMemo` the Provider's value, or every
consumer re-renders on every render. → `AuthProvider`, `NotificationsProvider`

**When it earns its place** — several components need *the same instance*, not
merely the same kind of data. → the `NotificationsProvider` header comment

**Your two contexts** — `AuthProvider` (root, throws if missing),
`NotificationsProvider` (per layout, degrades silently).

---

## Routing

| Thing | Meaning |
|---|---|
| `BrowserRouter` | Connects the app to the address bar. In `main.tsx`. |
| `Routes` / `Route` | The URL → component map. All of it is in `App.tsx`. |
| Nested route | A `Route` with children; parent and child both render. |
| `<Outlet />` | The hole in a layout where the child route renders. |
| Layout route | Shared chrome + `Outlet` + the auth guard. |
| `index` route | Matches the parent path exactly. |
| `<Navigate>` | Redirects when rendered. |
| `replace` | Replace the history entry instead of pushing. |
| `:id` | A captured segment. `useParams()` returns **strings**. |
| `<Link>` | Internal navigation, no reload. Use `<a>` only for external/`tel:`. |
| `<NavLink>` | A `Link` that knows it's active. `end` controls exact matching. |
| `lazy()` + `<Suspense>` | Code splitting; the fallback covers the pause. |

**Suspense placement** — a boundary decides how much of the screen a pause can
blank. The inner one in each layout is why the bars don't flash on navigation.

**URL as state** — `?tab=accepted#post-42` is a complete, shareable description
of a screen. → `MyBids` + `notifications.ts`

---

## Data fetching

**`fetch`** — rejects only on *network* failure. A 404 or 500 **resolves**; you
must check `res.ok`.

**`AbortController` / `AbortSignal`** — cancel an in-flight request. Aborts throw
a `DOMException` named `AbortError`, which is ignored, never displayed.

**Race condition** — two requests in flight, the slower one lands last and wins.
Fixed with a `useRef` request-id counter. → `latest` in `useAsync`

**`loading` vs `refreshing`** — nothing to show yet, vs a fetch is running.
Branch on `loading` so a refetch doesn't blank the page.

**Cache key** — a string identifying a logical page. Shared keys share data
(`'updates'`, `'profile:tutor'`). Include everything the fetcher varies on.

**`mutate`** — replace cached data locally. Writes through to the cache.

**Optimistic update** — apply the change immediately, revert on failure. →
bookmark (ch 8), withdraw (ch 12), send (ch 13)

**`mutate` vs `reload`** — `mutate` when you can compute the result; `reload`
when the server does more than you can model.

**Debounce** — act only after input stops for N ms. The cleanup clearing the
previous timeout *is* the mechanism.

**Polling** — re-fetch on a timer; paused on `visibilitychange`, fires
immediately on return. 12s/30s/45s/60s depending on how much the user is waiting.

---

## Forms

| | Controlled | Uncontrolled |
|---|---|---|
| Value lives in | React state | The DOM |
| Props | `value` + `onChange` | `defaultValue` / `defaultChecked` |
| Read on submit | From state | `new FormData(form)` |
| Use when | something depends on it live | you only need it at submit |
| In your code | `BidModal`, `Messages` composer | `PostTuition`, `TeachingProfile` |

**`FormData`** — `.get(name)` for one value, `.getAll(name)` for a repeated name
(checkbox groups).

**Hidden input bridge** — a React-stateful control exposing its values to
`FormData` via `<input type="hidden" name={name} value={x} />`. → `SubjectPicker`

**`hidden` not `&&`** — unmounting a step would remove its values from the DOM.
→ `PostTuition`'s four fieldsets

**No `required` on hidden fields** — the browser blocks submit with a bubble it
can't display.

**Radio group `name`** — radios with the same `name` are one group. Namespace
them per instance (`student-1-gender`).

**`event.preventDefault()`** — first line of every submit handler, or the page
reloads.

**`type="button"`** — on any button inside a form that isn't the submit.

---

## Events

**Bubbling** — events travel from the target up through ancestors. A handler on
the `<form>` sees keystrokes from every field.

**`preventDefault()`** — stop the browser's default action. Bubbling continues.

**`stopPropagation()`** — stop the event travelling further.

**`e.defaultPrevented`** — a deeper handler already called `preventDefault()`.
→ `PostTuition`'s Enter handler respecting `SubjectPicker`

**`onMouseDown` vs `onClick`** — mousedown fires before blur. Needed for
click-to-select lists. → `SubjectPicker` suggestions

**`e.target.value` is always a string** — `Number(...)` it for ranges and numeric
fields.

---

## JavaScript / TypeScript

| Thing | Meaning |
|---|---|
| `?.` | Optional chaining — `undefined` instead of throwing. |
| `??` | Nullish coalescing — falls back only on `null`/`undefined`. |
| `!= null` | Catches `null` and `undefined` only. The idiomatic loose check. |
| `...` | Spread — copy an array/object, or expand arguments. |
| Template literal | `` `a ${b}` `` |
| `.map` / `.filter` / `.flatMap` / `.some` / `.find` / `.findIndex` | Array methods used throughout. |
| `.filter(Boolean)` | Drop falsy entries. |
| `Set` | De-duplicated collection; O(1) `.has()`. |
| `Map` | Key→value store. Used for `useAsync`'s cache. |
| `new URL` / `URLSearchParams` | Correct URL and query-string building. |
| `JSON.stringify` / `JSON.parse` | Objects ↔ text. |
| `60_000` | Numeric separator; readability only. |
| `void expr` | "Deliberately not awaiting this promise." |
| `interface` | An object shape. Erased at build time. |
| `type X = 'a' \| 'b'` | Union — one of a fixed set. |
| `Record<K, V>` | Typed lookup object. Missing a key fails to compile. |
| `Partial<T>` | All fields of `T`, optional. |
| `T['field']` | Indexed access — the type of that field. |
| `<T>` generic | A type placeholder filled at the call site. |
| `as T` | An assertion, not a check. |
| `as const` | Infer the narrowest literal types. |
| `!` | Non-null assertion — "trust me". |
| `(x): x is T` | Type predicate — narrows after a guard. |
| `unknown` | Honest "no type info". Safer than `any`. |
| `A & B` | Intersection — satisfies both. |
| `import type` | Types only; emits no JavaScript. |
| `declare global` | Extend a built-in global type like `Window`. |
| `instanceof` | Runtime check; narrows an `unknown`. |
| `ReturnType<typeof f>` | Whatever that function returns. |

---

## Browser APIs used

`localStorage` (always in a `try/catch`), `fetch`, `AbortController`,
`FormData`, `URL` / `URLSearchParams`, `ResizeObserver`, `document.visibilityState`
+ `visibilitychange`, `scrollIntoView`, `window.scrollTo`, `navigator.onLine`,
`toLocaleString` / `toLocaleTimeString` / `toLocaleDateString`,
`<details>`/`<summary>`, `<datalist>`, `tel:` links.

---

## Auth and security

**JWT** — `header.payload.signature`. Readable by anyone, unforgeable without the
key.

**Google ID token** — Google's JWT proving identity. Short-lived, used once, at
`POST /auth/google`.

**Access token** — *your* JWT, 30 days, sent as `Authorization: Bearer`. Stored
in `localStorage` under `tuitionbd.token`.

**`sub` / `aud` / `iss` / `exp`** — subject, audience, issuer, expiry. The
backend checks all four.

**Why `sub`, not email** — email addresses get reassigned; `sub` doesn't.

**CORS** — the browser requires the server to opt in to cross-origin requests.
`client.ts` probes `/health` to tell a CORS block from an unreachable API.

**Rate limiting (429)** — the backend's middleware ordering ensures a 429 carries
CORS headers, so it reads as "slow down" rather than a network error.

**The rule** — *the frontend makes the right thing easy; the backend makes the
wrong thing impossible.* Every frontend guard (`TutorLayout`'s role check, the
`.ac.bd` note, the bid range) is a convenience. The enforcement is in Python.

**Privacy by omission** — `guardian_phone` and `ApiParty.phone` are simply absent
until earned. The client can't leak what it never received.

---

## Accessibility patterns in this codebase

- `aria-label` on icon-only controls (save button, send button, bell).
- `aria-hidden="true"` on every decorative icon, and on a badge whose number is
  already in the parent's `aria-label`.
- `aria-pressed` on toggle buttons.
- `aria-current` on the active tab.
- `role="dialog"` + `aria-modal` + `aria-labelledby` on the bid sheet.
- `role="combobox"` / `listbox` / `option` + `aria-expanded` / `aria-selected` on
  `SubjectPicker`.
- `role="alert"` on error messages, `role="status"` on progress messages.
- Visually-hidden real inputs (`sr-only`, `fopt__input`) rather than
  `display: none`, so they stay focusable.
- `<label htmlFor>` wrapping every control.
- Semantic elements: `<nav>`, `<main>`, `<aside>`, `<fieldset>`/`<legend>`,
  `<blockquote>`, `<mark>`, `<details>`.

---

## Where to find things

```
src/
├── main.tsx                      boot: Router → Auth → App
├── App.tsx                       every route in the app
├── index.css                     global styles and CSS variables
│
├── shared/
│   ├── api/
│   │   ├── client.ts             api() — every request
│   │   ├── hooks.ts              useAsync, useDebounced, usePoll
│   │   ├── types.ts              wire shapes (snake_case)
│   │   ├── adapt.ts              wire → view conversion
│   │   └── notifications.ts      which route a notification leads to
│   ├── auth/
│   │   ├── AuthProvider.tsx      session Context
│   │   └── GoogleButton.tsx      Google's script + ID token
│   ├── chrome/
│   │   └── NotificationsProvider.tsx   bell Context
│   ├── components/               the shared UI kit
│   ├── data/                     fixed option lists + summary helpers
│   ├── pages/                    Landing, Login, Messages, Updates, Profile, NotFound
│   └── types.ts                  view shapes (camelCase)
│
├── tutor/
│   ├── layout/TutorLayout.tsx    guard + TopBar + Outlet + BottomNav
│   └── pages/                    FindTuitions, BidPreview, MyBids, Profile, TeachingProfile
│
└── guardian/
    ├── layout/GuardianLayout.tsx
    └── pages/                    MyTuitions, TuitionBids, PostTuition, Profile, Settings
```

**Backend, for cross-reference:**

```
backend/app/
├── main.py            FastAPI app, CORS, rate limiting, /health
├── deps.py            current_user / current_tutor / current_guardian
├── security.py        your JWTs, phone normalisation
├── google_auth.py     verifying Google's ID token
├── schemas.py         Pydantic request/response shapes
├── models.py          SQLAlchemy tables
└── routers/           auth, tuitions, bids, profiles, chat, notifications, updates
```

---

## Ten things to remember

1. **Derive, don't store.** If it can be computed from state or props, compute
   it.
2. **Replace, don't mutate.** React compares by reference.
3. **`useCallback` any function that goes into a dependency array** — otherwise
   you get an infinite fetch loop.
4. **`useMemo` every Context value** — otherwise every consumer re-renders
   constantly.
5. **Clean up every effect** — timers, listeners, observers, requests.
6. **Keys must be stable ids**, not indexes. Changing a key resets a component,
   which is sometimes exactly what you want.
7. **Controlled when something depends on the value live; uncontrolled
   otherwise.**
8. **Optimistic when you can predict the result; refetch when you can't.**
9. **Frontend guards are convenience. The backend is the enforcement.**
10. **Comment the *why*, especially when you fixed a bug.** Half of what's good
    about this codebase is written in its comments.

---

## Where to go next

Things in this app worth improving, if you want practice:

- `useAsync` loses the HTTP status (it keeps only `error.message`), which is why
  `Messages` has to string-match `'no such conversation'`. Keeping the `ApiError`
  would fix that properly.
- The `as unknown as React.FormEvent` cast in the message composer.
- The minimum-pay slider isn't debounced, unlike the search box.
- `TutorBid.rating` carries `'—'` as a sentinel, so `TutorBidCard` has to compare
  against a display string to recover a boolean.
- Auto-scroll in `Conversation` fires even when you've scrolled up to read
  history.
- API types are hand-written; FastAPI publishes `/openapi.json`, so they could be
  generated.
- There are no tests. The pure functions in `adapt.ts` are the easiest possible
  place to start.

← [Back to the index](00-start-here.md)
