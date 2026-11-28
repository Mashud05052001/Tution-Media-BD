# 14 — Notifications: a second Context, badges, and routing by meaning

> Files: `src/shared/chrome/NotificationsProvider.tsx`,
> `src/shared/api/notifications.ts`,
> `src/shared/components/TopBar/TopBar.tsx`,
> `src/shared/components/BottomNav/BottomNav.tsx`

The bell. One fetch, shared by four places, polled while you're looking.

---

## 14.1 Why this is a Provider

The file opens by arguing for its own existence:

```tsx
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
```

This is the sharpest statement of when Context earns its keep. A custom hook
like `useNotifications()` that called `useAsync` internally would still run
`useAsync` **once per component that calls it** — three components, three
intervals, three requests a minute.

A Provider calls `useAsync` once and shares the result.

> **The test:** do several components need *the data*, or do they need *the same
> instance of the data*? The first is a hook. The second is a Provider.

---

## 14.2 The provider

```tsx
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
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
```

**One Context consuming another.** `useAuth()` inside `NotificationsProvider` is
why the nesting order in chapter 5 matters: `AuthProvider` is in `main.tsx`,
`NotificationsProvider` is inside each layout, so the inner one can read the
outer one.

`enabled: signedIn` means the hooks are always *called* (rules of hooks) but
make no request when signed out. `usePoll(reload, POLL_MS, signedIn)` takes the
same flag as its third argument.

The destructuring comment is the same lesson as chapter 12: depend on the
specific functions, not the container object, or `useCallback` achieves nothing.

### `markRead` — optimistic, with a cheap guard

```tsx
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
```

The `changed` flag does two jobs:

- `if (n.id !== id || n.read_at) return n` — returning the **same object** for
  untouched rows means React can skip re-rendering them.
- If nothing changed (the row was already read), skip the request entirely.
  Clicking the same already-read notification twice costs nothing.

**Fire and forget**, with an explanation. The `.catch(() => {})` is required —
an unhandled rejection is noisy and in some environments fatal (chapter 6) —
and it genuinely doesn't matter here, because the next 45-second poll corrects
the state if the write failed.

Note the mild oddity: `changed` is assigned inside the `mutate` callback and
read right after. That works because `mutate` → `setData(updater)` runs the
updater synchronously. It's correct, but it depends on an implementation detail
of `useAsync` rather than a guarantee — a small thing to be aware of.

### `markAllRead` — awaited, with a rollback

```tsx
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
```

Different treatment, and deliberately so. Marking **all** read is an explicit,
deliberate action on many rows. If it fails, silently losing it would be worse
than one row — so it refetches to restore the truth.

`reloadNotes()` rather than storing a snapshot: the list may have changed since,
and the server has the real answer.

### The shared value

```tsx
  const value = useMemo<Chrome>(
    () => ({
      notifications,
      loading,
      unread: notifications.filter((n) => !n.read_at).length,
      unreadMessages: chat.data?.unread ?? 0,
      markRead,
      markAllRead,
      reload,
    }),
    [notifications, loading, chat.data, markRead, markAllRead, reload],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
```

`unread` is **derived**, not fetched. Counting unread rows client-side means the
badge updates the instant `markRead` runs, with no extra request.

`unreadMessages` comes from a separate endpoint (`/chat/unread`) because
messages aren't notification rows — they're a running count.

`useMemo` for the same reason as chapter 5: a fresh object would re-render every
consumer on every render.

### The forgiving consumer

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

The opposite of `useAuth`'s throw. Chapter 5 covered the reasoning: a missing
bell degrades to no badges; a missing session breaks everything.

> The fallback object is created fresh on every call, which would defeat memoing
> in a consumer — but only on pages with no provider, where there's nothing to
> re-render anyway. Harmless in practice, worth noticing.

---

## 14.3 Routing a notification by what it means

`src/shared/api/notifications.ts` — the whole file:

```ts
/**
 * Where a notification leads.
 *
 * One function, used by the bell and by the Updates feed, so a row cannot
 * mean one thing in the dropdown and another on the page. The API says what
 * happened (`kind`) rather than where to go, because routes are the client's
 * business — this is the only place that knows both.
 *
 * It always returns a destination. A row that announces something and then
 * does nothing when you press it is worse than one that takes you somewhere
 * roughly right, and Updates is always roughly right: it is the full feed plus
 * every arrangement the reader is in. Rows written before the API recorded a
 * kind or a post have been backfilled, but a future row with neither still
 * lands there rather than nowhere.
 */

import type { ApiNotification } from '@/shared/api/types'
import type { Role } from '@/shared/types'

export function notificationTarget(note: ApiNotification, role: Role): string {
  const home = role === 'tutor' ? '/tutor' : '/guardian'

  // A message always has a thread, and the thread is the only place the
  // reader could possibly want to land.
  if (note.kind === 'message' && note.thread_id != null) {
    return `${home}/messages/${note.thread_id}`
  }

  // A decision on a bid is the tutor's news, and My Bids is where it now
  // amounts to something: the tab names the outcome, and the anchor scrolls to
  // the row. A shortlist is still waiting, so it belongs under Pending.
  if (
    note.kind === 'bid_accepted' ||
    note.kind === 'bid_shortlisted' ||
    note.kind === 'bid_declined'
  ) {
    const tab =
      note.kind === 'bid_accepted'
        ? 'accepted'
        : note.kind === 'bid_declined'
          ? 'rejected'
          : 'pending'
    // Only a tutor receives these. A guardian reaching one anyway — a role
    // that changed under them — lands on their own Updates rather than a
    // route they do not have.
    if (role !== 'tutor') return '/guardian/updates'
    return note.post_id == null
      ? `/tutor/bids?tab=${tab}`
      : `/tutor/bids?tab=${tab}#post-${note.post_id}`
  }

  // A new bid is the guardian's news, and it belongs on that post's bid list.
  if (note.kind === 'bid_placed' && note.post_id != null) {
    return `/guardian/bids/${note.post_id}`
  }

  if (note.post_id != null) {
    return role === 'guardian'
      ? `/guardian/bids/${note.post_id}`
      : `/tutor/bid/${note.post_id}`
  }

  return role === 'tutor' ? '/tutor/bids' : '/guardian/updates'
}
```

### The API says *what*, the client says *where*

The backend stores `kind: 'bid_accepted'`, not `url: '/tutor/bids?tab=accepted'`.

That separation matters. Routes are a frontend concern — rename
`/tutor/bids` tomorrow and you change this one function, not every row already
in the database. The backend records the fact; the client decides what the fact
means for navigation.

### It always returns something

Four layers of fallback:

1. Exact match on `kind` + the data that kind needs.
2. `kind` matched but `post_id` missing → the tab without the anchor.
3. No `kind`, but a `post_id` → that post, per role.
4. Nothing at all → the role's activity page.

The docstring justifies it: *"A row that announces something and then does
nothing when you press it is worse than one that takes you somewhere roughly
right."*

### Why `kind` and `post_id` are nullable

```ts
export interface ApiNotification {
  id: number
  title: string
  meta: string | null
  /**
   * The post this is about, so the bell can link to it. Null on rows written
   * before the column existed, which render as plain text rather than a link.
   */
  post_id: number | null
  /**
   * What happened. Null on rows written before the column existed; those fall
   * back to the post. See shared/api/notifications.ts for the routing.
   */
  kind: ApiNotificationKind | null
  thread_id: number | null
  read_at: string | null
  created_at: string
}
```

**Schema evolution.** These columns were added after rows already existed. The
types say `| null` honestly, and the routing function handles it. This is what
real, deployed software looks like — not an excuse, a fact to code around.

### The tone helper

```ts
/**
 * A one-word label for the row's dot colour, so a decline does not look like
 * a hire in the list.
 */
export function notificationTone(note: ApiNotification): string {
  switch (note.kind) {
    case 'bid_accepted':
      return 'good'
    case 'bid_declined':
      return 'bad'
    case 'bid_shortlisted':
      return 'warn'
    case 'message':
      return 'chat'
    default:
      return 'info'
  }
}
```

Returns a word, not a colour. The word becomes a class name:

```tsx
className={`tbar__note tbar__note--link tbar__note--${notificationTone(note)}${note.read_at ? ' is-read' : ''}`}
```

So the palette lives in CSS and can be re-themed without touching TypeScript.

---

## 14.4 The bell dropdown, with no JavaScript

```tsx
<details className="tbar__pop" key={`bell-${pathname}`}>
  <summary className="tbar__icon" aria-label={`Notifications, ${unread} unread`}>
    <Bell className="tbar__bell" />
    {unread > 0 && (
      <span className="tbar__badge" aria-hidden="true">
        {unread}
      </span>
    )}
  </summary>

  <div className="tbar__menu tbar__menu--wide">
    <p className="tbar__menuHead">Notifications</p>
    ...
  </div>
</details>
```

`<details>` / `<summary>` is a **native HTML disclosure**. Click the summary and
the browser toggles it. No state, no outside-click handler, no escape-key
handler — all of that is built in, and it's keyboard-accessible for free.

The file's header explains:

```
One bar for both roles. The bell and account menus are native <details>
disclosures, so they open and close without any JavaScript.
```

And the one thing `<details>` can't do by itself — close when you navigate — is
handled with a key (chapter 3):

```tsx
// Re-keying on the path remounts the menus, so they close after navigating.
const { pathname } = useLocation()
```

Since the open state lives in the DOM element, a new element is a closed one.

### The rows

```tsx
{loading && notifications.length === 0 && (
  <p className="tbar__noteEmpty">Loading…</p>
)}
{!loading && notifications.length === 0 && (
  <p className="tbar__noteEmpty">Nothing new right now.</p>
)}
{/* Every row leads somewhere — see notificationTarget — so there
    is no longer a plain, unclickable variant. */}
{notifications.slice(0, 12).map((note) => (
  <Link
    key={note.id}
    to={notificationTarget(note, role)}
    className={`tbar__note tbar__note--link tbar__note--${notificationTone(
      note,
    )}${note.read_at ? ' is-read' : ''}`}
    onClick={() => openNote(note)}
  >
    <span className="tbar__noteDot" aria-hidden="true" />
    <span>
      <span className="tbar__noteTitle">{note.title}</span>
      <span className="tbar__noteMeta">
        {note.meta ? `${note.meta} · ` : ''}
        {timeAgo(note.created_at)}
      </span>
    </span>
  </Link>
))}
```

```tsx
/** Follow a notification: clear its dot straight away, then navigate. */
function openNote(note: ApiNotification) {
  markRead(note.id)
}
```

`onClick` on a `<Link>` runs **in addition to** navigation, not instead of it.
So the dot clears optimistically and the page changes — no `preventDefault`, no
manual `navigate`.

`.slice(0, 12)` caps the dropdown. The full list is one link away:

```tsx
<div className="tbar__menuFoots">
  <Link className="tbar__menuFoot" to={role === 'tutor' ? '/tutor/bids' : '/guardian/updates'}>
    {role === 'tutor' ? 'See all my bids' : 'See all updates'}
  </Link>
  {unread > 0 && (
    <button type="button" className="tbar__menuFoot" onClick={markAllRead}>
      Mark all as read
    </button>
  )}
</div>
```

"Mark all as read" only appears when there's something to mark.

### Accessible badges

```tsx
<summary className="tbar__icon" aria-label={`Notifications, ${unread} unread`}>
  <Bell className="tbar__bell" />
  {unread > 0 && (
    <span className="tbar__badge" aria-hidden="true">
      {unread}
    </span>
  )}
</summary>
```

The number is `aria-hidden` because it's already in the `aria-label`. Without
that, a screen reader announces "Notifications, 3 unread, 3" — the badge twice.

Same pattern on the Messages link:

```tsx
<Link
  className="tbar__icon tbar__iconLink"
  to={`/${role}/messages`}
  aria-label={unreadMessages > 0 ? `Messages, ${unreadMessages} unread` : 'Messages'}
>
  <MessageCircle className="tbar__bell" />
  {unreadMessages > 0 && (
    <span className="tbar__badge" aria-hidden="true">
      {unreadMessages}
    </span>
  )}
</Link>
```

---

## 14.5 `BottomNav` — the same counts, under a thumb

```tsx
interface Item {
  to: string
  label: string
  Icon: (props: { className?: string }) => React.ReactElement
  /** Which counter, if any, badges this tab. */
  badge?: 'updates' | 'messages'
  /** Match child routes too — a thread is still Messages. */
  deep?: boolean
}

const ITEMS: Record<Role, Item[]> = {
  tutor: [
    { to: '/tutor/tuitions', label: 'Find', Icon: Search },
    // Carries the unread badge, because a decision on a bid is what the
    // tutor is waiting for and this is where it lands.
    { to: '/tutor/bids', label: 'My Bids', Icon: Tag, badge: 'updates' },
    { to: '/tutor/messages', label: 'Chats', Icon: MessageCircle, badge: 'messages', deep: true },
    { to: '/tutor/profile', label: 'Profile', Icon: User },
  ],
  guardian: [
    { to: '/guardian/tuitions', label: 'Tuitions', Icon: Inbox },
    { to: '/guardian/post', label: 'Post', Icon: Plus },
    { to: '/guardian/updates', label: 'Updates', Icon: Bell, badge: 'updates' },
    { to: '/guardian/messages', label: 'Chats', Icon: MessageCircle, badge: 'messages', deep: true },
    { to: '/guardian/profile', label: 'Profile', Icon: User },
  ],
}
```

**Navigation as data.** A `Record<Role, Item[]>` keyed by role, with components
stored in it (`Icon: Search`). Adding a tab is adding an object.

```tsx
export default function BottomNav({ role }: { role: Role }) {
  const { unread, unreadMessages } = useNotifications()

  function countFor(item: Item): number {
    if (item.badge === 'updates') return unread
    if (item.badge === 'messages') return unreadMessages
    return 0
  }

  return (
    <nav className="bnav" aria-label="Sections">
      {ITEMS[role].map((item) => {
        const count = countFor(item)
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={!item.deep}
            className={({ isActive }) => `bnav__item${isActive ? ' is-active' : ''}`}
          >
            <span className="bnav__iconWrap">
              <item.Icon className="bnav__icon" />
              {count > 0 && (
                <span className="bnav__badge" aria-hidden="true">
                  {count > 9 ? '9+' : count}
                </span>
              )}
            </span>
            <span className="bnav__label">{item.label}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}
```

`<item.Icon className="bnav__icon" />` — a component from data, same as
`<option.Icon />` in `Login` (chapter 4). Capital letter required.

`end={!item.deep}` — the exact-match flag from chapter 3. `deep: true` on Chats
keeps the tab highlighted at `/tutor/messages/42`.

`{count > 9 ? '9+' : count}` — caps the badge so a two-digit number doesn't
blow out a tiny circle.

### The rationale

```tsx
/**
 * The phone's navigation.
 *
 * The top bar squeezes its tabs into a scrolling strip on a narrow screen,
 * which is reachable but easy to miss and nowhere near a thumb. This is the
 * same set of destinations put where a thumb already is, and it is the only
 * nav on a phone — the top bar hides its tabs at the same breakpoint.
 */
```

Two nav components, one visible at a time, coordinated by a CSS breakpoint —
not by JavaScript measuring the window. That matters: a JS-driven breakpoint
would need a resize listener, re-render on every drag, and would flash on first
paint.

---

## 14.6 The whole notification loop

```
Guardian accepts a bid
   │
   ▼
Backend writes a notification row:
   { kind: 'bid_accepted', post_id: 42, title: '...', read_at: null }
   │
   ▼  (up to 45s later, tab visible)
usePoll fires reload() → GET /notifications
   │
   ▼
NotificationsProvider: notes.data updates
   unread = notifications.filter(n => !n.read_at).length  → 1
   │
   ├──▶ TopBar badge: 1
   ├──▶ BottomNav "My Bids" badge: 1
   └──▶ Updates page row
   │
   ▼  tutor clicks the row
notificationTarget(note, 'tutor') → '/tutor/bids?tab=accepted#post-42'
   │
   ├──▶ markRead(42): mutate locally, POST /notifications/42/read (not awaited)
   │       badge → 0, immediately
   │
   └──▶ <Link> navigates
           MyBids reads ?tab=accepted  → the Accepted tab
           browser scrolls to #post-42 → the right row
```

Four components react to one fetch, and the badge clears before the write
finishes.

---

## 14.7 What to take away

1. **Provider when several components need the same *instance*** — not merely
   the same kind of data.
2. **Derive counts client-side** so they respond instantly to local changes.
3. **The API records what happened; the client decides where that leads.**
4. **Always return a destination.** A dead link is worse than an approximate one.
5. **Use native HTML where it already works** — `<details>` is a free, accessible
   dropdown.
6. **Nullable fields are honest** about schema history; handle them.
7. **Navigation as data** makes adding a destination a one-line change.
8. **`aria-hidden` on anything already covered by an `aria-label`.**

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **`<details>` / `<summary>`** | Native disclosure widget; no JS needed. |
| **Fire and forget** | Send a request, don't await it, swallow the error on purpose. |
| **Schema evolution** | Columns added later; older rows have nulls. |
| **Navigation as data** | Routes in an array/record instead of hard-coded JSX. |
| **Derived count** | Counting locally instead of asking the server again. |

Next: [15 — The adapt layer and shared UI](15-adapt-layer-and-shared-ui.md)
