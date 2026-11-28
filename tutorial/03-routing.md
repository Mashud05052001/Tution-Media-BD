# 3 — Routing: how a URL becomes a screen

> Files in this chapter: `src/App.tsx`, `src/tutor/layout/TutorLayout.tsx`,
> `src/guardian/layout/GuardianLayout.tsx`, `src/shared/components/BottomNav/BottomNav.tsx`

In a normal website, clicking a link asks the server for a new HTML page. In
this app there is only ever one HTML page, so **React Router** takes over: it
watches the address bar and swaps which component is on screen. No reload, no
white flash, no re-downloading the app.

---

## 3.1 The whole route table

`src/App.tsx` — the complete file:

```tsx
import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

/**
 * Every route is split out, so opening the landing page no longer downloads
 * the guardian post form, the tutor setup form and both boards with it.
 */
const Landing = lazy(() => import('@/shared/pages/Landing/Landing'))
const Login = lazy(() => import('@/shared/pages/Login/Login'))
const NotFound = lazy(() => import('@/shared/pages/NotFound/NotFound'))

/** The guardian's activity page; the tutor's equivalent is My Bids. */
const Updates = lazy(() => import('@/shared/pages/Updates/Updates'))
/** One screen for both roles. */
const Messages = lazy(() => import('@/shared/pages/Messages/Messages'))

const TutorLayout = lazy(() => import('@/tutor/layout/TutorLayout'))
const FindTuitions = lazy(() => import('@/tutor/pages/FindTuitions/FindTuitions'))
const BidPreview = lazy(() => import('@/tutor/pages/BidPreview/BidPreview'))
const MyBids = lazy(() => import('@/tutor/pages/MyBids/MyBids'))
const TutorProfile = lazy(() => import('@/tutor/pages/Profile/TutorProfile'))
const TeachingProfile = lazy(() => import('@/tutor/pages/TeachingProfile/TeachingProfile'))

const GuardianLayout = lazy(() => import('@/guardian/layout/GuardianLayout'))
const MyTuitions = lazy(() => import('@/guardian/pages/MyTuitions/MyTuitions'))
const TuitionBids = lazy(() => import('@/guardian/pages/TuitionBids/TuitionBids'))
const PostTuition = lazy(() => import('@/guardian/pages/PostTuition/PostTuition'))
const GuardianProfile = lazy(() => import('@/guardian/pages/Profile/GuardianProfile'))
const GuardianSettings = lazy(() => import('@/guardian/pages/Settings/Settings'))

/** Holds page height while a chunk arrives, so the layout does not jump. */
function RouteFallback() {
  return <div className="route-fallback" aria-hidden="true" />
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* shared */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        {/* One card does both now that Google is the only way in, so an old
            /signup link lands on the same place rather than a dead route. */}
        <Route path="/signup" element={<Login />} />

        {/* tutor — every child renders inside TutorLayout's top bar */}
        <Route path="/tutor" element={<TutorLayout />}>
          <Route index element={<Navigate to="/tutor/tuitions" replace />} />
          <Route path="tuitions" element={<FindTuitions />} />
          <Route path="bid/:id" element={<BidPreview />} />
          <Route path="bids" element={<MyBids />} />
          {/* My Bids absorbed the tutor's Updates page. Kept as a redirect so
              a bookmark, or a notification opened from an older session, still
              arrives somewhere rather than at Not Found. */}
          <Route path="updates" element={<Navigate to="/tutor/bids" replace />} />
          <Route path="messages" element={<Messages />} />
          <Route path="messages/:threadId" element={<Messages />} />
          <Route path="profile" element={<TutorProfile />} />
          <Route path="setup" element={<TeachingProfile />} />
        </Route>

        {/* guardian */}
        <Route path="/guardian" element={<GuardianLayout />}>
          <Route index element={<Navigate to="/guardian/tuitions" replace />} />
          <Route path="tuitions" element={<MyTuitions />} />
          <Route path="bids/:id" element={<TuitionBids />} />
          <Route path="post" element={<PostTuition />} />
          <Route path="updates" element={<Updates />} />
          <Route path="messages" element={<Messages />} />
          <Route path="messages/:threadId" element={<Messages />} />
          <Route path="profile" element={<GuardianProfile />} />
          <Route path="settings" element={<GuardianSettings />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
```

This single file is the **map of your entire application**. When you want to
know what screens exist, you read this.

---

## 3.2 `Routes` and `Route`

`<Routes>` looks at the current URL and renders **exactly one** matching
`<Route>`'s `element`. Think of it as a `switch` statement over the address bar.

```tsx
<Route path="/login" element={<Login />} />
```

- `path` — the URL to match.
- `element` — the JSX to render. Note it's `<Login />`, an actual element, not
  `Login`, the function.

`path="*"` is the catch-all. It matches anything no earlier route claimed, which
is why `NotFound` is last. React Router v7 scores routes by specificity rather
than order, so `*` loses to every real path — but writing it last keeps the file
readable.

### Two paths, one component

```tsx
<Route path="/login" element={<Login />} />
<Route path="/signup" element={<Login />} />
```

Since Google is the only way in, signing up and logging in are the same screen.
Rather than deleting `/signup` and breaking old links, both point at `Login`.

---

## 3.3 Nested routes and `<Outlet />`

This is the most important structural idea in the file:

```tsx
<Route path="/tutor" element={<TutorLayout />}>
  <Route path="tuitions" element={<FindTuitions />} />
  <Route path="bids" element={<MyBids />} />
  ...
</Route>
```

A `<Route>` with children renders its own `element` **and** the matching child
inside it. Child paths are relative — `path="tuitions"` under `path="/tutor"`
means `/tutor/tuitions`.

So visiting `/tutor/bids` renders `TutorLayout`, and inside it, `MyBids`.

Where "inside it"? Wherever the layout puts `<Outlet />`.

`src/tutor/layout/TutorLayout.tsx` — the whole file:

```tsx
import { Suspense } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import TopBar from '@/shared/components/TopBar/TopBar'
import BottomNav from '@/shared/components/BottomNav/BottomNav'
import { NotificationsProvider } from '@/shared/chrome/NotificationsProvider'
import { useAuth } from '@/shared/auth/AuthProvider'

const LINKS = [
  { to: '/tutor/tuitions', label: 'Find Tuitions' },
  // My Bids is the three states — pending, rejected, accepted — so there is
  // no second tab for "what happened"; the bell carries the rest.
  { to: '/tutor/bids', label: 'My Bids' },
]

export default function TutorLayout() {
  const { user, loading } = useAuth()

  // Wait for the stored token to be checked before deciding.
  if (loading) return <div className="route-fallback" aria-hidden="true" />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'tutor') return <Navigate to="/guardian/tuitions" replace />

  return (
    <NotificationsProvider>
      <TopBar role="tutor" roleLabel="Tutor" links={LINKS} profilePath="/tutor/profile" />
      <Suspense fallback={<div className="route-fallback route-fallback--inner" aria-hidden="true" />}>
        <Outlet />
      </Suspense>
      <BottomNav role="tutor" />
    </NotificationsProvider>
  )
}
```

`<Outlet />` is a **hole**. React Router drops the matched child route into it.

```
/tutor/tuitions  →  <TutorLayout>  <TopBar/>  <FindTuitions/>  <BottomNav/>  </TutorLayout>
/tutor/bids      →  <TutorLayout>  <TopBar/>  <MyBids/>        <BottomNav/>  </TutorLayout>
/tutor/profile   →  <TutorLayout>  <TopBar/>  <TutorProfile/>  <BottomNav/>  </TutorLayout>
```

### Why this is worth doing

Three things fall out of it, and all three matter:

1. **The chrome is written once.** The top bar and bottom bar appear on every
   tutor page without any page importing them.
2. **Navigating between tutor pages does not remount the bar.** React sees the
   same `TutorLayout` and `TopBar` in the tree, so it keeps them. Only the
   `Outlet` contents change. The bell's open/closed state, scroll position of
   the nav strip, everything survives.
3. **The guard is written once.** Those three `if` lines protect *every* tutor
   route. A new page added under `/tutor` is protected the moment it's added —
   you cannot forget.

`GuardianLayout.tsx` is the mirror image:

```tsx
const LINKS = [
  { to: '/guardian/tuitions', label: 'My Tuitions' },
  { to: '/guardian/post', label: 'Post a Tuition' },
  { to: '/guardian/updates', label: 'Updates' },
]

export default function GuardianLayout() {
  const { user, loading } = useAuth()

  if (loading) return <div className="route-fallback" aria-hidden="true" />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'guardian') return <Navigate to="/tutor/tuitions" replace />

  return (
    <NotificationsProvider>
      <TopBar role="guardian" roleLabel="Guardian" links={LINKS} profilePath="/guardian/profile" />
      <Suspense fallback={<div className="route-fallback route-fallback--inner" aria-hidden="true" />}>
        <Outlet />
      </Suspense>
      <BottomNav role="guardian" />
    </NotificationsProvider>
  )
}
```

The guard logic in full, in order:

| Condition | Result | Why |
|---|---|---|
| `loading` | blank placeholder | The saved token hasn't been checked yet. Deciding now would bounce a signed-in user to `/login`. |
| `!user` | → `/login` | Not signed in. |
| `user.role !== 'tutor'` | → `/guardian/tuitions` | Signed in, wrong role. A guardian landing on a tutor URL goes home rather than seeing an error. |

> This is **UI protection only**. It stops the wrong screen appearing. The real
> protection is the backend rejecting the request — see chapter 6. Never treat a
> frontend guard as security.

---

## 3.4 `index` routes and `Navigate`

```tsx
<Route index element={<Navigate to="/tutor/tuitions" replace />} />
```

`index` means "the parent's path exactly" — here, `/tutor` with nothing after
it. Instead of a page, it renders `<Navigate>`, a component that redirects the
moment it renders.

`replace` means **replace** the current history entry rather than pushing a new
one. Without it, `/tutor` → `/tutor/tuitions` would leave `/tutor` in the back
stack, and pressing Back would redirect you forward again — a trap.

This also keeps "where is home for a tutor?" defined in exactly one place. The
`TopBar` brand link relies on it:

```tsx
<Link className="tbar__brand" to={`/${role}`} aria-label={`${roleLabel} home`}>
```

It just links to `/tutor` or `/guardian` and lets the router decide the rest.

The same component handles the retired route:

```tsx
<Route path="updates" element={<Navigate to="/tutor/bids" replace />} />
```

The tutor's Updates page was merged into My Bids. Old bookmarks and old
notification links still land somewhere sensible instead of 404.

---

## 3.5 Route parameters — `:id`

```tsx
<Route path="bid/:id" element={<BidPreview />} />
<Route path="bids/:id" element={<TuitionBids />} />
<Route path="messages/:threadId" element={<Messages />} />
```

A segment starting with `:` is a **wildcard that captures its value**.
`/tutor/bid/42` matches `bid/:id` with `id = "42"`.

The component reads it with `useParams()`:

```tsx
// BidPreview.tsx
export default function BidPreview() {
  const { id } = useParams()

  const load = useCallback(() => api<ApiTuition>(`/tuitions/${id}`), [id])
  const { data, loading, error } = useAsync(load, Boolean(id))

  if (!id) return <Navigate to="/tutor/tuitions" replace />
  ...
```

**`useParams()` always returns strings**, never numbers — URLs are text. Which
is why `TuitionBids` converts before sending it as JSON:

```tsx
const thread = await api<ApiThread>('/chat/threads', {
  method: 'POST',
  body: { post_id: Number(id), tutor_id: tutorId },
})
```

and why `Messages` does the same:

```tsx
const { threadId } = useParams()
const openId = threadId ? Number(threadId) : null
```

### Optional-looking params, done with two routes

```tsx
<Route path="messages" element={<Messages />} />
<Route path="messages/:threadId" element={<Messages />} />
```

The same component serves both. With no `threadId`, `Messages` shows the thread
list and a "pick a conversation" placeholder; with one, it also opens that
thread. On a phone CSS hides the list when a thread is open, so one component
covers the two-pane desktop layout *and* the one-pane mobile one. The code that
switches is a single expression:

```tsx
<main className={`msgs${openId != null ? ' is-open' : ''}`}>
```

---

## 3.6 Navigating: `Link`, `NavLink`, `useNavigate`

### `<Link>` — a link the router intercepts

```tsx
// TuitionCard.tsx
<Link className="btn btn--primary btn--sm" to={`/tutor/bid/${tuition.id}`}>
  Place bid
  <ArrowRight />
</Link>
```

It renders a real `<a href>`, so right-click → open in new tab works and screen
readers announce it as a link. But a normal click is intercepted: the router
changes the URL and swaps the component, with **no page reload**.

> Never use a plain `<a href="/tutor/bids">` for an internal link. It reloads the
> whole app — losing all state, re-running the boot sequence, re-downloading the
> bundle. Your code correctly uses `<a>` only for genuinely external targets:
>
> ```tsx
> // Messages.tsx — a phone dialler, not a route
> <a className="conv__tool" href={`tel:${dialable(thread.other.phone)}`}>
> ```

### `<NavLink>` — a link that knows if it's active

```tsx
// TopBar.tsx
{links.map((link) => (
  <NavLink key={link.to} className="tbar__tab" to={link.to}>
    {link.label}
  </NavLink>
))}
```

`NavLink` automatically adds the class `active` when the current URL matches, so
the CSS can highlight the current tab without any JavaScript.

`BottomNav.tsx` uses the fuller form, where `className` is a *function*:

```tsx
<NavLink
  key={item.to}
  to={item.to}
  end={!item.deep}
  className={({ isActive }) => `bnav__item${isActive ? ' is-active' : ''}`}
>
```

React Router calls that function with `{ isActive, isPending, isTransitioning }`
and uses the returned string as the class.

**`end`** controls how matching works:

- `end={true}` — match the path **exactly**. `/tutor/tuitions` is active only on
  that exact URL.
- `end={false}` — match the path **and anything under it**.

Which is exactly why the item definitions carry a `deep` flag:

```tsx
{
  to: '/tutor/messages',
  label: 'Chats',
  Icon: MessageCircle,
  badge: 'messages',
  deep: true,
},
```

With `deep: true` → `end={false}`, so the Chats tab stays highlighted at
`/tutor/messages/42`. Without it, opening a thread would un-highlight the tab you
are standing in.

### `useNavigate()` — navigating from code

When the trigger isn't a click on a link but the result of some logic:

```tsx
// Login.tsx — after a successful sign-in
const navigate = useNavigate()

async function withGoogle(credential: string) {
  ...
  const token = await google(credential, role)
  const destination = token.is_new ? FIRST_STOP[token.role] : HOME[token.role]
  navigate(destination, { replace: true })
  ...
}
```

```tsx
// BidModal.tsx — after a bid is accepted by the server
await api(`/tuitions/${raw.id}/bids`, { method: 'POST', body: {...} })
navigate('/tutor/bids', { replace: true })
```

```tsx
// TopBar.tsx — after logging out
onClick={() => {
  logout()
  navigate('/login', { replace: true })
}}
```

`useNavigate()` returns a function. `navigate(path)` pushes a new history entry;
`navigate(path, { replace: true })` replaces the current one.

**When to use `replace`:** when going *back* to the page you just left would be
wrong. After posting a tuition, Back should not return you to a filled-in form
that would post a duplicate. After logging in, Back should not show the login
card again. Both use `replace`.

---

## 3.7 State in the URL: `useSearchParams` and `useLocation`

`MyBids.tsx` keeps its active tab in the query string:

```tsx
import { Link, useLocation, useSearchParams } from 'react-router-dom'

export default function MyBids() {
  // The tab lives in the URL, so a notification about a decision can open the
  // one it belongs to and a reload stays where it was.
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const fromUrl = params.get('tab')
  const [chosen, setChosen] = useState<Tab>('pending')
  const tab: Tab = isTab(fromUrl) ? fromUrl : chosen

  function selectTab(next: Tab) {
    setChosen(next)
    const copy = new URLSearchParams(params)
    copy.set('tab', next)
    // Replaced, so flipping between tabs does not fill the history stack.
    setParams(copy, { replace: true })
  }
```

`useSearchParams` is the router's version of `useState` for the `?key=value`
part of the URL. It returns `[params, setParams]` — deliberately the same shape
as `useState`, so it reads familiarly.

`params` is a standard browser `URLSearchParams` object, so `.get()`, `.set()`
and the constructor all work as they do everywhere else.

`new URLSearchParams(params)` makes a **copy** before mutating — the same
immutability rule as state in chapter 2. Mutating `params` directly would change
the object React is holding without telling it.

`useLocation()` gives the full current location: `pathname`, `search`, `hash`,
`state`. `MyBids` only wants the `#post-42` fragment, which lets a notification
link scroll to a specific row:

```tsx
<AcceptedTab engagements={engagements} loading={updates.loading} highlight={hash} />
```

and down in the card:

```tsx
highlighted={highlight === `#post-${e.post_id}`}
```

The matching `id` is set on the row that renders it:

```tsx
<li id={`post-${post.id}`} className={`bids__row bids__row--${bid.status}`} ...>
```

`TopBar` uses `useLocation` for something different — closing its menus:

```tsx
// Re-keying on the path remounts the menus, so they close after navigating.
const { pathname } = useLocation()
...
<details className="tbar__pop" key={`bell-${pathname}`}>
```

Changing a component's `key` makes React throw the old one away and build a
fresh one. Since the `<details>` element's open/closed state lives in the DOM,
a fresh element starts closed. This is a neat trick: **changing a `key` is how
you force a reset.** `Messages.tsx` uses it for a different reason:

```tsx
<Conversation
  key={openId}
  threadId={openId}
  ...
```

Switching threads gets a brand-new `Conversation` with empty draft, cleared
error, and fresh fetch — instead of one component awkwardly transitioning
between two conversations.

### The whole point of URL state

`/tutor/bids?tab=accepted#post-42` is a complete, shareable, reloadable
description of a screen. That exact string is what `notifications.ts` builds
when a tutor's bid is accepted:

```tsx
return note.post_id == null
  ? `/tutor/bids?tab=${tab}`
  : `/tutor/bids?tab=${tab}#post-${note.post_id}`
```

Had the tab been plain `useState`, that link could only ever open the default
tab.

---

## 3.8 `lazy` and `Suspense` — code splitting

Back at the top of `App.tsx`:

```tsx
const Landing = lazy(() => import('@/shared/pages/Landing/Landing'))
```

Compare the two import forms:

```tsx
import Landing from '@/shared/pages/Landing/Landing'   // static: always bundled
const Landing = lazy(() => import('...'))              // dynamic: a separate file
```

`import(...)` as a *function call* is a **dynamic import**. It returns a Promise
and tells Vite: put this module in its own `.js` chunk and fetch it only when
asked.

`lazy()` wraps that into a component. The first time React tries to render
`<Landing />`, it triggers the download, pauses, and resumes when it arrives.

### Why it matters here

Without it, a first-time visitor on the landing page downloads the guardian's
four-step post form, the tutor's four-step profile wizard, both boards, the
messaging screen and every icon — before seeing a word of marketing copy. With
it, they download the landing page, and nothing else until they navigate.

### `Suspense` — what to show during the pause

```tsx
<Suspense fallback={<RouteFallback />}>
  <Routes>
    ...
  </Routes>
</Suspense>
```

Any lazy component that pauses anywhere inside `<Suspense>` makes React render
the `fallback` instead, until it's ready.

```tsx
/** Holds page height while a chunk arrives, so the layout does not jump. */
function RouteFallback() {
  return <div className="route-fallback" aria-hidden="true" />
}
```

Not a spinner — an empty div with a CSS min-height. On a fast connection the
chunk arrives in milliseconds, and a spinner that flashes for 80ms reads as a
glitch. A reserved box means the page doesn't jump when the content lands.

`aria-hidden="true"` hides it from screen readers; there is nothing to announce.

### The second `Suspense`, inside each layout

```tsx
<TopBar role="tutor" ... />
<Suspense fallback={<div className="route-fallback route-fallback--inner" aria-hidden="true" />}>
  <Outlet />
</Suspense>
<BottomNav role="tutor" />
```

This is the detail that makes navigation feel instant. Without it, the outer
`Suspense` in `App` would catch the pause — and its fallback replaces
*everything*, including the top and bottom bars. You would see the entire app
chrome vanish and come back on every navigation.

With an inner `Suspense`, only the `<Outlet />` area goes blank. The bars stay
put. **A `Suspense` boundary defines how much of the screen a pause is allowed
to blank out** — so you place it as close to the thing that might pause as you
can.

---

## 3.9 One full navigation, step by step

A tutor on `/tutor/tuitions` clicks "Place bid" on post 42.

1. `TuitionCard` renders `<Link to="/tutor/bid/42">`. The user clicks it.
2. React Router intercepts the click, calls `history.pushState`, URL becomes
   `/tutor/bid/42`. **No page load.**
3. `BrowserRouter` notices and re-renders everything below it.
4. `<Routes>` re-matches. `/tutor` still matches `TutorLayout`, and
   `bid/:id` now matches `BidPreview`.
5. Because `TutorLayout` is the *same component* as before, React keeps it,
   `TopBar` and `BottomNav` mounted and untouched. Nothing about the chrome
   re-renders needlessly.
6. `BidPreview` has never been loaded, so `lazy` starts fetching its chunk. The
   inner `Suspense` shows its fallback — the bars stay on screen.
7. The chunk arrives. `BidPreview` renders.
8. `useParams()` gives it `{ id: '42' }`.
9. `useAsync` fires `GET /tuitions/42` (chapters 6–7).
10. `BidPreview` renders `<FindTuitions />` underneath and `<BidModal>` over it —
    because the design is a sheet laid over the board, not a separate page.

That last point is worth seeing:

```tsx
/** The board with the bid sheet for one tuition laid over it. */
export default function BidPreview() {
  const { id } = useParams()

  const load = useCallback(() => api<ApiTuition>(`/tuitions/${id}`), [id])
  const { data, loading, error } = useAsync(load, Boolean(id))

  if (!id) return <Navigate to="/tutor/tuitions" replace />

  return (
    <>
      <FindTuitions />
      {!loading && !error && data && (
        <BidModal tuition={adaptTuition(data)} raw={data} />
      )}
    </>
  )
}
```

`<>...</>` is a **Fragment** — a wrapper that renders no DOM element of its own.
A component must return a single root, but you don't always want an extra
`<div>` wrapping things and breaking your CSS layout. The Fragment solves that.
(The long form is `<React.Fragment>`; you need it only when you must give it a
`key`.)

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **`BrowserRouter`** | Connects the app to the address bar. Wraps everything. |
| **`Routes` / `Route`** | The URL-to-component map. |
| **Nested route** | A `Route` with children; parent and child both render. |
| **`<Outlet />`** | The hole in a layout where the matched child renders. |
| **Layout route** | A route whose element is shared chrome plus an `Outlet`. |
| **`index` route** | Matches the parent path exactly. |
| **`<Navigate>`** | A component that redirects when rendered. |
| **`replace`** | Replace the current history entry instead of pushing. |
| **Route param (`:id`)** | A captured URL segment, read with `useParams()`. Always a string. |
| **`<Link>`** | Internal navigation without a reload. |
| **`<NavLink>`** | A `Link` that knows whether it's active; `end` controls exact matching. |
| **`useNavigate()`** | Navigate from code rather than from a click. |
| **`useSearchParams()`** | `useState` for the `?query=string`. |
| **`useLocation()`** | The current `pathname` / `search` / `hash`. |
| **Changing `key` to reset** | A new key makes React discard and rebuild a component. |
| **`lazy()` + dynamic `import()`** | Code splitting — load a page's JS only when needed. |
| **`<Suspense fallback>`** | What to show while something inside is loading. |
| **Fragment `<>...</>`** | Group elements without adding a DOM node. |

Next: [4 — Google login](04-google-login.md)
