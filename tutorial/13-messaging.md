# 13 — Messaging: polling, optimistic send, and auto-scroll

> File: `src/shared/pages/Messages/Messages.tsx`

One component serving both roles, both the list view and the thread view, and
both desktop two-pane and mobile one-pane layouts. It's the most *behaviourally*
complex screen in the app.

---

## 13.1 Helpers at the top

```tsx
/** +880 1712 345678, from the 01712345678 the API stores. */
function dialable(phone: string): string {
  return `+880${phone.replace(/^0/, '')}`
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

function dayLabel(iso: string): string {
  const then = new Date(iso)
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(new Date()) - midnight(then)) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
```

`dialable` reverses the normalisation from chapter 10. `/^0/` is "a zero at the
start" — `^` anchors it, so only a leading zero goes.

`dayLabel` compares **midnights**, not timestamps. A message at 23:50 last night
and one at 00:10 this morning are 20 minutes apart but belong to different days.
Comparing raw timestamps would call the first one "Today". Zeroing both to
midnight first is the fix.

`86_400_000` is milliseconds in a day, with numeric separators for readability.

`toLocaleTimeString` / `toLocaleDateString` are built-in formatters. `'en-GB'`
gives 24-hour time and `7 Oct` rather than `Oct 7`.

---

## 13.2 The outer component

```tsx
export default function Messages() {
  const { user } = useAuth()
  const { threadId } = useParams()
  const navigate = useNavigate()
  // Opening a thread marks it read server-side, so the badges in both bars
  // are stale the moment the pane paints. This is what corrects them.
  const bell = useNotifications()
  const role = user?.role === 'tutor' ? 'tutor' : 'guardian'
  const home = `/${role}`
  const openId = threadId ? Number(threadId) : null

  const loadThreads = useCallback(
    (signal: AbortSignal) => api<ApiThread[]>('/chat/threads', { signal }),
    [],
  )
  const threads = useAsync(loadThreads, { key: 'chat:threads' })
  usePoll(threads.reload, 30_000)

  const threadList = useMemo(() => threads.data ?? [], [threads.data])
  const open = useMemo(
    () => threadList.find((t) => t.id === openId) ?? null,
    [threadList, openId],
  )
```

### One component, two roles

```tsx
const role = user?.role === 'tutor' ? 'tutor' : 'guardian'
const home = `/${role}`
```

`home` is then used for every internal link:

```tsx
to={`${home}/messages/${thread.id}`}
to={`${home}/updates`}
```

So the component never branches on role for routing — it computes a prefix once.
The only place role actually changes the *content* is the subtitle:

```tsx
<p className="msgs__sub">
  {role === 'tutor'
    ? 'Guardians who have shortlisted or hired you.'
    : 'Tutors who have bid on your posts.'}
</p>
```

and the empty state:

```tsx
<p className="msgs__quiet">
  {role === 'tutor'
    ? 'No threads yet. One opens the moment a guardian shortlists or accepts your bid.'
    : 'No threads yet. Shortlist a tutor, or open a chat from any bid on your posts.'}
</p>
```

Both tell you what to *do*, from your own side, which is what an empty state is
for.

### One component, two layouts

```tsx
<main className={`msgs${openId != null ? ' is-open' : ''}`}>
  <aside className="msgs__list"> ... </aside>
  <section className="msgs__pane"> ... </section>
</main>
```

Desktop: both columns side by side, always. Phone: CSS hides the list when
`is-open` is present. One component, two very different layouts, zero
JavaScript — the breakpoint lives entirely in the stylesheet.

`openId != null` rather than `openId` — because thread id `0` would be falsy.
Defensive, and the right habit.

### `useMemo` on an empty array

```tsx
const threadList = useMemo(() => threads.data ?? [], [threads.data])
```

This looks pointless — `?? []` is cheap. But without `useMemo`, `[]` is a **new
array object** every render, so `open`'s `useMemo` (which depends on
`threadList`) would recompute every time. Memoising the fallback keeps the
identity stable.

`Conversation` does the same, with the reason written down:

```tsx
// Memoised so the day-grouping below is not recomputed on every render by
// a fresh empty array.
const rows = useMemo(() => messages.data ?? [], [messages.data])
```

> **A real gotcha:** `[]` and `{}` are never `===` to another `[]` or `{}`. A
> fresh default value breaks every memo downstream of it.

---

## 13.3 `key` to reset a component

```tsx
<Conversation
  key={openId}
  threadId={openId}
  thread={open}
  meId={user?.id ?? -1}
  home={home}
  onRead={bell.reload}
  onSent={() => {
    threads.reload()
    bell.reload()
  }}
  onMissing={() => navigate(`${home}/messages`, { replace: true })}
/>
```

`key={openId}` is the most important prop here. Switching threads changes the
key, so React **unmounts the old `Conversation` and mounts a fresh one** rather
than updating it in place.

What that buys, for free:

- `draft` resets — you don't carry a half-typed message into another chat.
- `error` clears.
- `told` (the "already marked read" ref) resets.
- `messages` starts a new fetch instead of showing the previous thread's
  messages during the transition.

Without the key, you'd need a `useEffect` watching `threadId` and resetting four
things by hand, and you'd forget one. Chapter 3 introduced this trick for
`TopBar`'s menus; this is the more substantial use.

### Callbacks upward

```tsx
onRead={bell.reload}
onSent={() => {
  threads.reload()
  bell.reload()
}}
onMissing={() => navigate(`${home}/messages`, { replace: true })}
```

`Conversation` doesn't know about the bell or the thread list. It reports three
events and the parent decides what they mean — the lifting-state-up pattern from
chapter 2, applied to side effects rather than state.

`meId={user?.id ?? -1}` — `-1` is a sentinel that can never match a real
`sender_id`, so if the user were somehow missing, no bubble would be wrongly
styled as yours.

---

## 13.4 `Conversation`

```tsx
function Conversation({
  threadId,
  thread,
  meId,
  home,
  onRead,
  onSent,
  onMissing,
}: {
  threadId: number
  /** From the list, when it has loaded; the header falls back until then. */
  thread: ApiThread | null
  meId: number
  home: string
  /** Reading the thread clears its unread rows; the badges need telling. */
  onRead: () => void
  onSent: () => void
  onMissing: () => void
}) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const loadMessages = useCallback(
    (signal: AbortSignal) =>
      api<ApiMessage[]>(`/chat/threads/${threadId}/messages`, { signal }),
    [threadId],
  )
  // Not cached by key: a thread read from cache would paint messages that may
  // already have been answered, and this is the one screen where that matters.
  const messages = useAsync(loadMessages)
  usePoll(messages.reload, 12_000)
```

**Deliberately uncached.** Everywhere else in the app, stale-then-revalidate is
the right trade. Here it isn't: showing a conversation as it was five minutes
ago, even for 200ms, is actively misleading.

**12-second polling**, the fastest in the app, because this is where someone is
actively waiting for a reply.

`thread` is nullable because the list might not have loaded yet, and the header
degrades gracefully:

```tsx
<span className="conv__avatar" aria-hidden="true">
  {thread ? initialsOf(thread.other.name) : '…'}
</span>

<div className="conv__who">
  <p className="conv__name">
    {thread?.other.name ?? 'Conversation'}
    {thread?.hired && <span className="conv__hired">Hired</span>}
  </p>
  <p className="conv__meta">
    {thread ? `${thread.post_title} · ${thread.post_code}` : ''}
  </p>
</div>
```

The messages render immediately; the header fills in a moment later.

---

## 13.5 Three effects, three jobs

### "Mark read, but only once"

```tsx
  // Fires once per thread opened, not per poll: the unread rows are gone
  // after the first read, so there is nothing left for a later fetch to
  // clear.
  const told = useRef(false)
  useEffect(() => {
    if (!told.current && rows.length > 0) {
      told.current = true
      onRead()
    }
  }, [rows.length, onRead])
```

A **ref as a one-shot latch**. The effect depends on `rows.length`, so it re-runs
every poll — but `told.current` makes the body run once.

Why a ref and not state? Because flipping it must not cause a re-render. It's
bookkeeping, not display (chapter 4).

And it resets per thread automatically, because `key={openId}` remounts the
whole component.

The GET of messages marks them read server-side, so `onRead()` → `bell.reload()`
refreshes the badges that are now wrong.

### "Leave if the thread doesn't exist"

```tsx
  // A thread that 404s was deleted with its post, or never belonged to this
  // account. Either way the pane cannot show it, so step back to the list.
  useEffect(() => {
    if (loadError && loadError.toLowerCase().includes('no such conversation')) onMissing()
  }, [loadError, onMissing])
```

Honest assessment: this is the weakest line in the file. It matches on the error
*message text*, so rewording the backend's message silently breaks it.

The cause is that `useAsync` surfaces `error` as a `string`, having already
extracted `.message` from the `ApiError`. The status code is lost. Checking
`err.status === 404` would be sturdier, and that would mean having `useAsync`
keep the `ApiError` rather than just its message — a genuine improvement worth
making.

### Auto-scroll

```tsx
  // Jump to the newest message whenever the thread grows — on open, on poll,
  // and on send.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [rows.length])
```

```tsx
<div className="conv__scroll">
  ...
  <div ref={endRef} />
</div>
```

An **empty div as a scroll anchor**, at the bottom of the list.
`scrollIntoView` scrolls its container so that element is visible.

Depending on `[rows.length]` rather than `[rows]` means it fires when the count
changes — on open, on a new message arriving via poll, on send — but not on
every re-render.

> It also scrolls when the user has deliberately scrolled up to read history and
> a poll brings in a new message. The usual refinement is to only auto-scroll
> when already near the bottom. Worth knowing as a possible improvement.

---

## 13.6 Optimistic send with rollback

This is the most complete optimistic update in the app.

```tsx
  async function send(event: React.FormEvent) {
    event.preventDefault()
    const body = draft.trim()
    if (!body || sending) return

    setSending(true)
    setError(null)
    // Shown straight away with a negative id, so the thread does not sit still
    // while the round trip happens. Replaced by the server's row on success.
    const pending: ApiMessage = {
      id: -Date.now(),
      conversation_id: threadId,
      sender_id: meId,
      body,
      read_at: null,
      created_at: new Date().toISOString(),
    }
    messages.mutate((current) => [...(current ?? []), pending])
    setDraft('')

    try {
      const saved = await api<ApiMessage>(`/chat/threads/${threadId}/messages`, {
        method: 'POST',
        body: { body },
      })
      messages.mutate((current) =>
        (current ?? []).map((m) => (m.id === pending.id ? saved : m)),
      )
      onSent()
    } catch (err) {
      messages.mutate((current) => (current ?? []).filter((m) => m.id !== pending.id))
      // Handed back rather than lost, so a failed send is a retry and not a
      // retype.
      setDraft(body)
      setError(err instanceof ApiError ? err.message : 'Could not send that message')
    } finally {
      setSending(false)
    }
  }
```

Walk through it:

**1. Guard.** `if (!body || sending) return` — no empty messages, no
double-sends.

**2. Build a fake message.**

```tsx
id: -Date.now(),
```

A **negative id**. Real ids from the database are positive, so a negative one
can never collide — and it's unique, since `Date.now()` is milliseconds. That
makes it a reliable handle for finding this exact message again, whether to
replace it or remove it.

**3. Append it and clear the input.**

```tsx
messages.mutate((current) => [...(current ?? []), pending])
setDraft('')
```

The message appears instantly. The composer clears. The UI behaves as if it
worked.

**4. Send, and on success swap the fake for the real.**

```tsx
const saved = await api<ApiMessage>(...)
messages.mutate((current) =>
  (current ?? []).map((m) => (m.id === pending.id ? saved : m)),
)
```

The server's row has the real id, real timestamp, and `read_at` tracking. The
bubble doesn't visibly change — it just becomes real.

**5. On failure, remove it and hand the text back.**

```tsx
messages.mutate((current) => (current ?? []).filter((m) => m.id !== pending.id))
setDraft(body)
setError(...)
```

That `setDraft(body)` is a small act of kindness with a comment attached:

> Handed back rather than lost, so a failed send is a retry and not a retype.

A failed send on a flaky connection returns your text to the box. You press send
again. You don't retype it.

**6. `finally` releases the button** either way.

### `{ body: { body } }` is not a typo

```tsx
await api<ApiMessage>(`/chat/threads/${threadId}/messages`, {
  method: 'POST',
  body: { body },
})
```

The outer `body` is `api()`'s option. The inner is the JSON payload
`{ "body": "..." }` using shorthand property syntax — `{ body }` means
`{ body: body }`.

---

## 13.7 Date separators

```tsx
  /** Date separators: a bubble carries one when the day changed before it. */
  const withDays = useMemo(
    () =>
      rows.map((m, i) => {
        const label = dayLabel(m.created_at)
        const previous = i > 0 ? dayLabel(rows[i - 1]!.created_at) : null
        return { message: m, dayLabel: label === previous ? null : label }
      }),
    [rows],
  )
```

Each message is paired with a day label, or `null` when the previous message was
on the same day. So the label renders only when the day changes — and the first
message always gets one, because `previous` is `null`.

Transforming the data into exactly the shape the render needs, rather than
computing it inline, keeps the JSX clean:

```tsx
withDays.map(({ message, dayLabel: label }) => (
  <div key={message.id}>
    {label && <p className="conv__day">{label}</p>}
    <div className={`conv__bubble${message.sender_id === meId ? ' is-mine' : ''}`}>
      <p className="conv__text">{message.body}</p>
      <p className="conv__stamp">
        {clockTime(message.created_at)}
        {message.sender_id === meId && message.read_at && (
          <Check className="conv__read" />
        )}
      </p>
    </div>
  </div>
))
```

`({ message, dayLabel: label })` — destructuring with rename in the parameter
list, because `dayLabel` is already a function name in scope.

`message.sender_id === meId` decides which side the bubble sits on — a CSS class,
not two different components.

The read tick appears only on your own messages that have been read. Two
conditions, both necessary: you don't need a tick on *their* message, and an
unread one shouldn't have it.

---

## 13.8 The composer

```tsx
<form className="conv__composer" onSubmit={send}>
  <textarea
    className="conv__input"
    placeholder="Write a message…"
    rows={1}
    value={draft}
    maxLength={2000}
    onChange={(e) => setDraft(e.target.value)}
    onKeyDown={(e) => {
      // Enter sends; Shift+Enter starts a line. On a touch keyboard
      // Enter is a newline, so the button is the only way there.
      if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
        e.preventDefault()
        void send(e as unknown as React.FormEvent)
      }
    }}
  />
  <button
    type="submit"
    className="conv__send"
    disabled={sending || draft.trim().length === 0}
    aria-label="Send message"
  >
    <Send className="conv__sendIcon" />
  </button>
</form>
```

**Controlled**, because the send button's disabled state depends on the draft
being non-empty — live.

### Enter behaviour, three cases

| Input | Behaviour |
|---|---|
| Enter on desktop | Send |
| Shift+Enter on desktop | Newline |
| Enter on a touch device | Newline (the button sends) |

```tsx
!('ontouchstart' in window)
```

Touch detection. On a phone keyboard the Enter key is a newline key and people
expect it to behave that way; hijacking it would be wrong. The `in` operator
checks whether a property exists on an object — here, whether the browser
exposes touch events at all.

```tsx
void send(e as unknown as React.FormEvent)
```

Two oddities:

- **`void`** before a promise-returning call means "I know this returns a
  promise and I'm deliberately not awaiting it." Without it, linters flag a
  floating promise.
- **`as unknown as`** is a double assertion. TypeScript won't let you cast a
  `KeyboardEvent` straight to a `FormEvent` — they're unrelated. Going through
  `unknown` forces it. It works because `send` only uses `.preventDefault()`,
  which both have. It is a code smell; the cleaner fix would be to split the
  logic out of the submit handler so neither event type needs casting.

---

## 13.9 The thread list

```tsx
<ul className="msgs__threads">
  {threadList.map((thread) => (
    <li key={thread.id}>
      <Link
        className={`msgs__thread${thread.id === openId ? ' is-active' : ''}${
          thread.unread > 0 ? ' is-unread' : ''
        }`}
        to={`${home}/messages/${thread.id}`}
      >
        <span className="msgs__avatar" aria-hidden="true">
          {initialsOf(thread.other.name)}
        </span>
        <span className="msgs__threadText">
          <span className="msgs__threadTop">
            <span className="msgs__threadName">{thread.other.name}</span>
            {thread.last_message_at && (
              <span className="msgs__threadTime">{timeAgo(thread.last_message_at)}</span>
            )}
          </span>
          <span className="msgs__threadPost">{thread.post_title}</span>
          <span className="msgs__threadLast">
            {thread.last_message ?? 'No messages yet — say hello.'}
          </span>
        </span>
        {thread.unread > 0 && <span className="msgs__count">{thread.unread}</span>}
      </Link>
    </li>
  ))}
</ul>
```

Two independent state classes combined in one template literal — a thread can be
active, unread, both, or neither.

Everything inside the `<Link>` is a `<span>`, not a `<div>`. An `<a>` may only
contain inline content; a `<div>` inside it is invalid HTML and can confuse
assistive technology. CSS makes them block-level visually.

**Threads stay attached to their post**, which the placeholder explains:

```tsx
<div className="msgs__placeholder">
  <MessageCircle className="msgs__placeholderIcon" />
  <p className="msgs__placeholderTitle">Pick a conversation</p>
  <p className="msgs__quiet">
    Threads stay attached to the tuition they are about, so nothing gets crossed.
  </p>
</div>
```

The same guardian and tutor can have two separate threads about two separate
posts — which is why `ApiThread` carries `post_id`, `post_code` and
`post_title`.

---

## 13.10 Conditional tools in the header

```tsx
<div className="conv__tools">
  {thread?.other.phone && (
    <a
      className="conv__tool"
      href={`tel:${dialable(thread.other.phone)}`}
      title={dialable(thread.other.phone)}
    >
      <Phone className="conv__toolIcon" />
      <span className="conv__toolLabel">Call</span>
    </a>
  )}
  {thread && (
    <Link
      className="conv__tool"
      to={
        thread.other.role === 'tutor'
          ? `/guardian/bids/${thread.post_id}`
          : `/tutor/bid/${thread.post_id}`
      }
    >
      <span className="conv__toolLabel">View post</span>
    </Link>
  )}
</div>
```

**The Call button appears only when there is a number**, and there is a number
only once a bid between the two has been accepted:

```ts
export interface ApiParty {
  id: number
  name: string
  role: ApiRole
  /** Institution for a tutor, area for a guardian. */
  subtitle: string | null
  /** Present only once a bid between the two has been accepted. */
  phone: string | null
}
```

The privacy rule from chapters 9 and 11, enforced by the field simply not being
there. The frontend writes no privacy logic at all — it renders what it was
given.

`<a href="tel:...">` is a genuine external link (chapter 3), so `<a>` is correct
here, not `<Link>`.

**"View post" routes by the other person's role**, not your own — if they're a
tutor, you must be the guardian, so you go to your bid list for that post.

---

## 13.11 What this screen teaches

1. **`key` to reset** beats manually clearing four pieces of state.
2. **Optimistic UI with full rollback**, including handing the text back.
3. **Negative ids** as collision-proof temporary handles.
4. **A ref as a one-shot latch** for "do this once per mount".
5. **Memoise fallback `[]`** or you break every memo below it.
6. **Poll at the rate the user's attention justifies** — 12s here, 60s on My
   Bids, never while hidden.
7. **Don't cache what must be current**, and write down why.
8. **Privacy by omission** — the server doesn't send what you haven't earned.
9. **Two known rough edges**: the error-message string match, and the
   `as unknown as` cast. Both are fixable, and knowing they're there is part of
   reading code honestly.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **Optimistic send** | Render the message before the server confirms it. |
| **Rollback** | Undo an optimistic change when the request fails. |
| **Temporary id** | A negative/synthetic id for an unsaved item. |
| **One-shot latch** | A ref flag so an effect's body runs once. |
| **Scroll anchor** | An empty element at the end + `scrollIntoView`. |
| **`in` operator** | `'x' in obj` — property existence check. |
| **`void expr`** | "Deliberately not awaiting this promise." |
| **Double assertion** | `as unknown as T` — forcing an unrelated cast. |
| **Shorthand property** | `{ body }` means `{ body: body }`. |

Next: [14 — Notifications](14-notifications.md)
