# 11 — The guardian's side: reviewing and deciding on bids

> Files: `src/guardian/pages/MyTuitions/MyTuitions.tsx`,
> `src/guardian/pages/TuitionBids/TuitionBids.tsx`,
> `components/TutorBidCard.tsx`

A guardian posts, waits, then compares bids and picks one. Two screens.

---

## 11.1 `MyTuitions` — the list of your own posts

```tsx
export default function MyTuitions() {
  const { unreadMessages } = useNotifications()

  const load = useCallback(() => api<ApiTuition[]>('/tuitions/mine'), [])
  const { data, loading, error } = useAsync(load, { key: 'tuitions:mine' })

  const posts = useMemo(() => (data ?? []).map((p) => adaptPostedTuition(p)), [data])

  /**
   * Posts with bids nobody has ruled on yet.
   *
   * The only thing on this screen that is actually waiting on the guardian,
   * which is why it is the only thing in the rail.
   */
  const waiting = useMemo(
    () => (data ?? []).filter((p) => p.status !== 'filled' && p.bid_count > 0),
    [data],
  )
```

**Two derivations from one fetch.** `posts` is the adapted list for the cards;
`waiting` is the raw list filtered for the sidebar. One request, two views.

Note that `waiting` filters `data` (raw) rather than `posts` (adapted), because
it needs `bid_count` as a number — `adaptPostedTuition` turns that into
`bidCountLabel: "3 bids received"`, which you can't compare against zero.

### Destructuring one field from a Context

```tsx
const { unreadMessages } = useNotifications()
```

Only the message count is needed, for a badge:

```tsx
<Link className="gt__shortcut" to="/guardian/messages">
  <MessageCircle />
  <span>Your conversations</span>
  {unreadMessages > 0 && <span className="gt__badge">{unreadMessages}</span>}
  <ArrowRight />
</Link>
```

### The "waiting on you" rail

```tsx
<aside className="page__rail">
  {waiting.length > 0 && (
    <section className="card gt__waiting">
      <h2 className="card__title gt__cardTitle">Waiting on you</h2>
      <ul className="gt__waitList">
        {waiting.map((post) => (
          <li key={post.id}>
            <Link to={`/guardian/bids/${post.id}`}>
              <span className="gt__waitName">
                {post.students.map((s) => s.class_label).join(' + ')}
              </span>
              <span className="gt__waitCount">
                {post.bid_count} {post.bid_count === 1 ? 'bid' : 'bids'}
              </span>
              <ArrowRight />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )}
```

The whole section disappears when there's nothing waiting — rather than showing
an empty card saying "nothing waiting". An empty box is visual noise.

Note `s.class_label` with an underscore: this is the **raw** `ApiStudent`, not
the adapted `Student` with `classLabel`. The naming convention from chapter 6 is
doing its job — the snake_case tells you instantly which side of the boundary
you're on.

### Pluralisation, two ways

```tsx
{post.bid_count} {post.bid_count === 1 ? 'bid' : 'bids'}
```

inline here, but `adapt.ts` has a helper for the same job:

```ts
function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}
```

```ts
bidCountLabel:
  t.bid_count === 0 ? 'No bids yet' : plural(t.bid_count, 'bid received', 'bids received'),
```

The adapter version handles the zero case specially, because "0 bids received"
is colder than "No bids yet".

---

## 11.2 `TuitionBids` — two fetches for one screen

```tsx
export default function TuitionBids() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const loadPost = useCallback(() => api<ApiTuition>(`/tuitions/${id}`), [id])
  const post = useAsync(loadPost, Boolean(id))

  const loadBids = useCallback(() => api<ApiBidWithTutor[]>(`/tuitions/${id}/bids`), [id])
  const bids = useAsync(loadBids, Boolean(id))

  const view = useMemo(() => (post.data ? adaptTuition(post.data) : null), [post.data])
  const rows = useMemo(
    () => (bids.data ?? []).map((b) => adaptTutorBid(b, post.data?.budget ?? 0)),
    [bids.data, post.data],
  )
```

Two `useAsync` calls, running **in parallel** — neither waits for the other.
Both guarded by `Boolean(id)`, so neither fires without an id (chapter 7).

Neither is cached, deliberately: this screen changes every time anyone acts on
it, and showing a stale bid list while the guardian is deciding would be worse
than a brief wait.

### `adaptTutorBid` needs both

```tsx
const rows = useMemo(
  () => (bids.data ?? []).map((b) => adaptTutorBid(b, post.data?.budget ?? 0)),
  [bids.data, post.data],
)
```

Because the thing a guardian actually wants to know is **how this bid compares
to what they offered**:

```ts
export function adaptTutorBid(b: ApiBidWithTutor, budget: number): TutorBid {
  const delta = b.amount - budget
  const vsBudget =
    delta === 0
      ? 'Matches your budget'
      : delta < 0
        ? `${taka(-delta)} below budget`
        : `${taka(delta)} above budget`

  return {
    id: String(b.id),
    tutorId: b.tutor.id,
    name: b.tutor.name,
    initials: initialsOf(b.tutor.name),
    institution: b.tutor.institution ?? '',
    rating: b.tutor.rating != null ? b.tutor.rating.toFixed(1) : '—',
    reviews: plural(b.tutor.review_count, 'review', 'reviews'),
    experience:
      b.tutor.experience_years != null
        ? `${b.tutor.experience_years} yrs teaching`
        : 'New tutor',
    verified: b.tutor.verified,
    amount: taka(b.amount),
    vsBudget,
    message: b.message ?? '',
    subjects: b.tutor.subjects,
    status: b.status,
  }
}
```

`?? 0` for the budget handles the window where the bids have loaded but the post
hasn't. The deltas are briefly wrong, then correct themselves when `post.data`
arrives and the `useMemo` re-runs.

**`!= null` is deliberate.** `rating != null` with loose `!=` is one of the two
cases where non-strict comparison is idiomatic: it catches both `null` and
`undefined` and nothing else. `rating !== null` would miss `undefined`;
`!rating` would wrongly treat a rating of `0` as missing.

**The `'—'` placeholder** matters downstream. `TutorBidCard` reads it back:

```tsx
const rated = bid.rating !== '—'
```

Which is a slight smell — comparing against a magic display string to recover a
boolean the adapter already knew. A cleaner shape would be `rating: number | null`
plus a formatted string. Worth knowing as a thing you could improve.

---

## 11.3 The decision handler

```tsx
type Decision = 'accept' | 'shortlist' | 'decline'

async function decide(bidId: string, action: Decision) {
  setError(null)
  setBusy(true)
  try {
    await api(`/bids/${bidId}/${action}`, { method: 'POST' })
    bids.reload()
    post.reload()
  } catch (err) {
    setError(err instanceof ApiError ? err.message : 'Could not reach the server')
  } finally {
    setBusy(false)
  }
}
```

**One function for three actions.** The `Decision` union type means the action
can be interpolated straight into the URL — `/bids/42/accept`,
`/bids/42/shortlist`, `/bids/42/decline` — and a typo like `'acccept'` fails to
compile.

Wired up as three one-line closures:

```tsx
<TutorBidCard
  key={bid.id}
  bid={bid}
  busy={busy}
  onAccept={() => decide(bid.id, 'accept')}
  onShortlist={() => decide(bid.id, 'shortlist')}
  onDecline={() => decide(bid.id, 'decline')}
  onMessage={() => message(bid.tutorId)}
/>
```

### Why `reload()` and not `mutate()`

Chapter 8's bookmark was optimistic. This one isn't, and the difference is
instructive. Accepting a bid causes, server-side:

- that bid becomes `accepted`
- the post's status becomes `filled`
- the other bids may be auto-declined
- notifications are written for every affected tutor
- the guardian's phone number becomes visible to the winner
- a chat thread may be created

Too much to model in the client. So: do it, then ask what happened.

> **The rule:** `mutate` when you can compute the new state yourself with
> certainty. `reload` when the server does more than you can predict.

`busy` is a single flag for the whole page — every button on every card disables
while any decision is in flight:

```tsx
<button type="button" className="btn btn--primary btn--sm" onClick={onAccept} disabled={busy}>
  Accept
</button>
```

Blunt, and correct: accepting two tutors simultaneously is not a thing a
guardian should be able to attempt.

---

## 11.4 Opening a chat — an idempotent POST

```tsx
/**
 * Open the thread with one bidder and go to it.
 *
 * The endpoint is idempotent — it returns the existing thread if there is
 * one — so this is the same call whether it is the first message or the
 * fiftieth, and the guardian never has to find the thread themselves.
 */
async function message(tutorId: number) {
  setError(null)
  setBusy(true)
  try {
    const thread = await api<ApiThread>('/chat/threads', {
      method: 'POST',
      body: { post_id: Number(id), tutor_id: tutorId },
    })
    navigate(`/guardian/messages/${thread.id}`)
  } catch (err) {
    setError(err instanceof ApiError ? err.message : 'Could not open that conversation')
    setBusy(false)
  }
}
```

**Idempotent** means calling it twice has the same effect as calling it once. The
API either creates the thread or returns the existing one, so the client never
has to ask "does a thread exist yet?" — it just says "give me the thread" and
gets one.

This removes an entire branch and a round trip from the frontend.

### The missing `finally` — and why it's right

```tsx
} catch (err) {
  setError(...)
  setBusy(false)     // ← only here
}
```

No `finally` block. On success, `busy` stays `true` — because `navigate()` is
about to unmount this page. Clearing it would be pointless, and leaving it set
keeps the buttons disabled during the transition, so nothing can be
double-clicked on the way out.

Compare with `decide`, which stays on the page and therefore needs `finally`.
Small difference, deliberate.

`Number(id)` because `useParams` gives strings (chapter 3), and the API expects
a number in JSON.

---

## 11.5 Loading and error, as early returns

```tsx
if (post.loading) {
  return (
    <main className="page">
      <p className="gbids__loading">Loading…</p>
    </main>
  )
}

if (post.error || !view || !post.data) {
  return (
    <main className="page">
      <EmptyState
        title="Could not load this tuition"
        body={post.error ?? 'It may have been removed.'}
        actionLabel="Back to my tuitions"
        actionTo="/guardian/tuitions"
      />
    </main>
  )
}
```

Different from `FindTuitions`'s single chained-ternary. Here the whole page is
meaningless without the post, so an early return is clearer than nesting
everything in a conditional.

The triple check `post.error || !view || !post.data` is partly for TypeScript:
after it, the compiler knows `post.data` is non-null, so `post.data.budget`
below needs no `?.`:

```tsx
<p className="gbids__budget">{taka(post.data.budget)}</p>
```

That's **narrowing by control flow** — TypeScript tracking what must be true
after a guard. It's why guard clauses often make the rest of a function cleaner
than the logic alone would suggest.

Note the bids list has its own, separate loading state further down:

```tsx
{bids.loading ? (
  <p className="gbids__loading">Loading bids…</p>
) : rows.length > 0 ? (
  ...
```

Two independent fetches, two independent loading states. The post header renders
as soon as the post arrives, without waiting for the bids.

---

## 11.6 `TutorBidCard`

```tsx
/**
 * One tutor, as the guardian compares them.
 *
 * Built to be read down a column: who, what they charge against the budget,
 * then why. The star rating and review count sat beside every name even when
 * both were empty, which is most tutors on a new marketplace — "★ — (0
 * reviews)" is worse than nothing, so they appear only once there is a rating.
 */
export default function TutorBidCard({ bid, busy, onAccept, onShortlist, onDecline, onMessage }: Props) {
  const overBudget = bid.vsBudget.includes('above')
  const decided = bid.status === 'accepted' || bid.status === 'declined'
  const rated = bid.rating !== '—'
```

Three derived booleans at the top, each used once or twice below. Naming them
makes the JSX readable:

```tsx
<p className={`tbid__vs${overBudget ? ' is-over' : ''}`}>{bid.vsBudget}</p>
```

```tsx
{!decided && (
  <>
    <button ... onClick={onDecline}>Decline</button>
    <button ... onClick={onShortlist} disabled={busy || bid.status === 'shortlisted'}>Shortlist</button>
    <button ... onClick={onAccept}>Accept</button>
  </>
)}
```

`decided` is a terminal state — accepted or declined bids lose their action
buttons entirely. Shortlisted keeps them, because shortlisting is a step, not a
conclusion. The Shortlist button is additionally disabled when already
shortlisted:

```tsx
disabled={busy || bid.status === 'shortlisted'}
```

### Status as a CSS class

```tsx
<article className={`tbid tbid--${bid.status}`}>
```

`tbid--accepted`, `tbid--declined`, `tbid--shortlisted`, `tbid--pending`. All
colour lives in CSS; the component just reports the state.

### Pills

```tsx
{bid.status === 'accepted' && <span className="pill pill--ok">Hired</span>}
{bid.status === 'declined' && <span className="pill pill--neutral">Declined</span>}
{bid.status === 'shortlisted' && <span className="pill pill--warn">Shortlisted</span>}
```

Three `&&`s instead of a lookup object, because each renders different markup
and only one can be true. Readable, if slightly repetitive — a `Record` would
work here too.

### Graceful absence

```tsx
<p className="tbid__meta">
  {bid.institution || 'Institution not listed'} · {bid.experience}
  {rated && (
    <>
      {' · '}
      <Star filled />
      {bid.rating}
    </>
  )}
</p>
```

- Missing institution → a neutral phrase, not a blank.
- `experience` is already handled in the adapter: `'New tutor'` rather than
  "null yrs teaching".
- Rating only appears when there is one — the header comment explains that
  "★ — (0 reviews)" actively undermines trust on a new marketplace.

```tsx
{bid.message && <p className="tbid__message">{bid.message}</p>}

{bid.subjects.length > 0 && (
  <ul className="tbid__subjects">
    {bid.subjects.map((subject) => (
      <li key={subject} className="chip">{subject}</li>
    ))}
  </ul>
)}
```

No empty quote box, no empty chip row.

### The verified tick

```tsx
<h3 className="tbid__name">
  {bid.name}
  {bid.verified && (
    <span className="tbid__verified" title="Identity verified">
      <Check />
    </span>
  )}
</h3>
```

`title` gives a hover tooltip. (For something this meaningful, `aria-label` or
visible text would be better — `title` isn't reliably announced by screen
readers. A small accessibility gap worth noting.)

### Initials as an avatar

```tsx
<span className="tbid__avatar" aria-hidden="true">
  {bid.initials}
</span>
```

```ts
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}
```

Split on whitespace, drop empties, take the first two words, take their first
letters. `"Rahman Shadik Chowdhury"` → `"RS"`.

`.filter(Boolean)` is a neat idiom: `Boolean` as a function returns `false` for
`''`, so it drops empty strings from a double-space split.

`p[0]!` — the non-null assertion, because TypeScript types array indexing as
possibly `undefined`. Safe after `.filter(Boolean)`.

`aria-hidden="true"` because the full name is right next to it; a screen reader
announcing "R S Rahman Shadik" is noise.

---

## 11.7 The privacy line, again

```tsx
<p className="gbids__privacy">
  <Lock />
  Your number is shared only with the tutor you accept.
</p>
```

The guardian sees this while deciding; the tutor saw the mirror image while
bidding (chapter 9). Same rule, stated to both sides at the moment each needs
reassuring — and enforced by the API, which simply omits the field until it's
earned.

---

## 11.8 Patterns worth carrying forward

1. **Parallel fetches** for independent data on one screen; separate loading
   states so each renders as it arrives.
2. **One handler, a union-typed action.** Three buttons, one function, no
   duplication, typo-proof.
3. **`reload` over `mutate`** when the server's response to an action is more
   than you can model.
4. **A page-level `busy` flag** when the actions are mutually exclusive.
5. **Idempotent endpoints** remove branches from the client.
6. **Guard clauses narrow types**, which cleans up everything after them.
7. **Absent data gets a phrase, not a blank** — and sometimes gets nothing at
   all, when showing an empty value is worse than silence.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **Idempotent** | Repeating the call has the same effect as doing it once. |
| **Parallel fetching** | Independent requests started together, not chained. |
| **Control-flow narrowing** | TypeScript tracking what a guard clause proved. |
| **`!= null`** | Catches `null` and `undefined` only — the idiomatic loose check. |
| **`.filter(Boolean)`** | Drop falsy entries from an array. |
| **Terminal state** | A status with no further actions available. |

Next: [12 — My Bids](12-my-bids.md)
