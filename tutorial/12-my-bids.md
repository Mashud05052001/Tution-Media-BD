# 12 — My Bids: tabs, URL state, and optimistic delete

> Files: `src/tutor/pages/MyBids/MyBids.tsx`,
> `src/shared/components/ui/Tabs.tsx`,
> `src/shared/components/EngagementCard/EngagementCard.tsx`

The tutor's second screen: every bid they've placed, in three buckets. It
introduces **sub-components in one file**, **URL-backed tab state**, and
another optimistic update.

---

## 12.1 Tab state that lives in the URL

```tsx
type Tab = 'pending' | 'rejected' | 'accepted'

function isTab(value: string | null): value is Tab {
  return value === 'pending' || value === 'rejected' || value === 'accepted'
}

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

### Two sources, one answer

```tsx
const tab: Tab = isTab(fromUrl) ? fromUrl : chosen
```

The URL wins if it names a valid tab; otherwise local state does. The local
state exists as a fallback for a URL with no `?tab=` at all.

`isTab` is the **type guard** from chapter 2. It does two jobs at once:
rejecting garbage (`?tab=banana` falls back to `chosen` rather than breaking),
and telling TypeScript that `fromUrl` is a `Tab` inside the true branch.

### Why the URL at all

So that `notifications.ts` can build a link straight to the right tab and row:

```ts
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
  if (role !== 'tutor') return '/guardian/updates'
  return note.post_id == null
    ? `/tutor/bids?tab=${tab}`
    : `/tutor/bids?tab=${tab}#post-${note.post_id}`
}
```

`/tutor/bids?tab=accepted#post-42` is a complete description of a screen. With
plain `useState`, a notification could only ever open the default tab and the
user would have to go hunting.

`replace: true` on the setter keeps Back meaningful — clicking through four tabs
shouldn't mean four presses of Back to leave the page.

---

## 12.2 Three fetches, three jobs

```tsx
  /**
   * One request for the bids themselves.
   *
   * Each post comes back with this tutor's own bid on it, so there is nothing
   * left to stitch together — filled posts included, since a tutor who was
   * hired still needs to see one.
   */
  const loadPosts = useCallback(
    (signal: AbortSignal) => api<ApiTuition[]>('/bids/mine/posts', { signal }),
    [],
  )
  const posts = useAsync(loadPosts, { key: 'bids:posts' })
  const { reload: reloadPosts } = posts

  /**
   * And one for what an acceptance turned into.
   *
   * `/bids/mine/posts` knows that a bid was accepted; only this knows the
   * thread opened with it, how much of it is unread, and the guardian's
   * number in the shape the card renders.
   */
  const loadUpdates = useCallback(
    (signal: AbortSignal) => api<ApiUpdates>('/updates', { signal }),
    [],
  )
  const updates = useAsync(loadUpdates, { key: 'updates' })
  const { reload: reloadUpdates } = updates

  const loadSaved = useCallback(
    (signal: AbortSignal) => api<ApiTuition[]>('/tuitions/saved', { signal }),
    [],
  )
  const saved = useAsync(loadSaved, { key: 'tuitions:saved' })
```

Three parallel requests. Note `/bids/mine/posts` returns **posts**, not bids —
each with `my_bid` attached. That shape means the screen gets the bid and its
context in one request instead of fetching bids then fetching each post.

`key: 'updates'` is deliberately shared with `HiredBanner` (chapter 7), so
arriving from the board costs nothing.

### Polling for the other side's decision

```tsx
  // A decision arrives from the guardian's side, so this page has to notice it
  // on its own. Paused while the tab is hidden.
  const refresh = useCallback(() => {
    reloadPosts()
    reloadUpdates()
  }, [reloadPosts, reloadUpdates])
  usePoll(refresh, 60_000)
```

The destructuring (`const { reload: reloadPosts } = posts`) is what makes
`useCallback` work here — depending on `[posts, updates]` would mean a new
`refresh` every render, since those are new objects each time (chapter 5).

`60_000` uses a **numeric separator** — just `60000` with an underscore for
readability. Pure syntax, no runtime meaning.

---

## 12.3 Bucketing

```tsx
interface Row {
  bid: ApiBid
  post: ApiTuition
}

  const rows = useMemo<Row[]>(
    () =>
      (posts.data ?? [])
        .map((post) => ({ bid: post.my_bid, post }))
        .filter((r): r is Row => Boolean(r.bid)),
    [posts.data],
  )
```

`my_bid` is typed `ApiBid | null`, so after `.map` the items are
`{ bid: ApiBid | null, post: ApiTuition }`. The filter removes the nulls — but
TypeScript can't infer that from `.filter(x => Boolean(x.bid))` alone.

```tsx
.filter((r): r is Row => Boolean(r.bid))
```

The `(r): r is Row` annotation is a **type predicate** (chapter 2). It tells the
compiler that whatever survives this filter is a `Row`, with a non-null `bid`.
Everything downstream can then write `r.bid.status` without `?.`.

```tsx
  const buckets = useMemo(() => {
    // Shortlisted belongs with pending: the guardian has shown interest but
    // has not decided, so from this side it is still waiting.
    const pending = rows.filter(
      (r) => r.bid.status === 'pending' || r.bid.status === 'shortlisted',
    )
    const rejected = rows.filter((r) => r.bid.status === 'declined')
    return { pending, rejected }
  }, [rows])

  const engagements = updates.data?.engagements ?? []

  const counts: Record<Tab, number> = {
    pending: buckets.pending.length,
    rejected: buckets.rejected.length,
    accepted: engagements.length,
  }
```

**Four API statuses mapped onto three tabs.** `shortlisted` joins `pending`,
because from the tutor's point of view both mean "still waiting". The shortlist
is still surfaced, just as a pill rather than a tab:

```tsx
{bid.status === 'shortlisted' && <span className="pill pill--warn">Shortlisted</span>}
```

A good example of the UI's vocabulary not having to match the database's.

And note the **accepted** tab counts `engagements`, from a different endpoint
entirely — because an accepted bid isn't really a bid any more, it's an
arrangement with a phone number and a chat thread attached.

---

## 12.4 Building the tabs

```tsx
const TAB_TONE: Record<Tab, TabDef<Tab>['tone']> = {
  pending: 'info',
  rejected: 'bad',
  accepted: 'ok',
}
```

```tsx
  const tabs: TabDef<Tab>[] = (['pending', 'rejected', 'accepted'] as const).map((id) => ({
    id,
    label: id[0]!.toUpperCase() + id.slice(1),
    count: counts[id],
    tone: TAB_TONE[id],
  }))
```

`id[0]!.toUpperCase() + id.slice(1)` capitalises: `pending` → `Pending`.

**`as const`** is doing real work. Without it, the array's type is `string[]`, so
`id` is `string`, and `counts[id]` fails because `counts` is keyed by `Tab`. With
`as const`, TypeScript infers the narrowest possible type —
`readonly ['pending', 'rejected', 'accepted']` — so `id` is a `Tab`.

`TabDef<Tab>['tone']` is an indexed access type again (chapter 2), so the tone
values stay tied to what `Tabs` actually accepts.

Then rendered with the generic component from chapter 2:

```tsx
<Tabs tabs={tabs} active={tab} onChange={selectTab} label="Bid status" />
```

`Tabs<T extends string>` infers `T = Tab` from `tabs`, so `onChange` is typed
`(id: Tab) => void` and `selectTab` fits exactly.

---

## 12.5 Optimistic withdraw

```tsx
  async function withdraw(bidId: number) {
    // Drop the row at once — the server returns 204, so a refetch would only
    // confirm what is already known. The list is restored if the call fails.
    const previous = posts.data
    posts.mutate((current) => (current ?? []).filter((p) => p.my_bid?.id !== bidId))
    try {
      await api(`/bids/${bidId}`, { method: 'DELETE' })
    } catch (err) {
      if (previous) posts.mutate(previous)
      console.error('[bids] could not withdraw', err)
    }
  }
```

The same optimistic shape as the bookmark in chapter 8, with one addition:
**snapshot the whole previous list** before mutating.

For a boolean toggle, reverting means flipping it back. For a deletion, you need
the removed item *and its position*, so keeping the entire previous array is
simplest and safest.

`p.my_bid?.id !== bidId` — optional chaining, since `my_bid` may be `null`. When
it is, `undefined !== bidId` is `true`, so the post is kept. Correct by accident
in a way that's worth checking rather than assuming.

Why optimistic here but not for accept/decline (chapter 11)? Because deleting a
row is fully predictable. Accepting a bid cascades.

---

## 12.6 Sub-components in the same file

The file declares four components below the main one:

```tsx
/* ---------- pending ---------- */
function PendingTab({ rows, onWithdraw }: { rows: Row[]; onWithdraw: (bidId: number) => void }) { ... }

/* ---------- rejected ---------- */
function RejectedTab({ rows }: { rows: Row[] }) { ... }

/* ---------- accepted ---------- */
function AcceptedTab({ engagements, loading, highlight }: {...}) { ... }

/* ---------- the shell the pending and rejected rows share ---------- */
function BidRow({ bid, post, children }: { bid: ApiBid; post: ApiTuition; children: React.ReactNode }) { ... }
```

None exported. **A component doesn't need its own file.** The rule of thumb this
codebase follows: split out when it's reused elsewhere (`EmptyState`, `Tabs`,
`EngagementCard`) or when the file gets unwieldy. Otherwise keep related code
together, where it's easier to read.

The `/* ---------- name ---------- */` banners are a plain, effective way to
make a 350-line file navigable.

Dispatched by the tab:

```tsx
{posts.loading ? (
  <p className="bids__loading">Loading your bids…</p>
) : posts.error ? (
  <EmptyState title="Could not load your bids" body={posts.error} />
) : tab === 'accepted' ? (
  <AcceptedTab engagements={engagements} loading={updates.loading} highlight={hash} />
) : tab === 'rejected' ? (
  <RejectedTab rows={buckets.rejected} />
) : (
  <PendingTab rows={buckets.pending} onWithdraw={withdraw} />
)}
```

---

## 12.7 `BidRow` — composition with `children`

```tsx
function BidRow({
  bid,
  post,
  children,
}: {
  bid: ApiBid
  post: ApiTuition
  children: React.ReactNode
}) {
  return (
    <li
      id={`post-${post.id}`}
      className={`bids__row bids__row--${bid.status}`}
      style={{ ['--accent' as string]: curriculumOf(post.students[0].curriculum).color }}
    >
      <div className="bids__rowMain">
        <div className="bids__rowTop">
          <h2 className="bids__rowTitle">
            {classSummary(adaptTuition(post).students)} · {post.area}
          </h2>
          {bid.status === 'shortlisted' && <span className="pill pill--warn">Shortlisted</span>}
          <Link className="bids__rowLink" to={`/tutor/bid/${post.id}`}>
            View post <ArrowRight />
          </Link>
        </div>
        {children}
      </div>

      <div className="bids__rowSide">
        <p className="bids__amount">{taka(bid.amount)}</p>
        <p className="bids__budget">budget {taka(post.budget)}</p>
      </div>
    </li>
  )
}
```

Pending and rejected rows share a frame — title, area, amount, budget — and
differ in the middle. Rather than a `variant` prop with conditionals inside,
`BidRow` takes `children` and each tab fills the slot:

```tsx
// PendingTab
<BidRow key={bid.id} bid={bid} post={post}>
  <p className="bids__rowMeta">
    {subjectSummary(adaptTuition(post).students)} · Placed {timeAgo(bid.created_at)} ·{' '}
    {post.bid_count} competing {post.bid_count === 1 ? 'bid' : 'bids'}
  </p>
  {bid.message && <p className="bids__message">{bid.message}</p>}
  <div className="bids__rowActions">
    <button type="button" className="btn btn--danger btn--sm" onClick={() => onWithdraw(bid.id)}>
      Withdraw
    </button>
  </div>
</BidRow>
```

```tsx
// RejectedTab
<BidRow key={bid.id} bid={bid} post={post}>
  <p className="bids__rowMeta">
    {subjectSummary(adaptTuition(post).students)} · Turned down{' '}
    {timeAgo(bid.decided_at ?? bid.created_at)} · {post.bid_count}{' '}
    {post.bid_count === 1 ? 'bid' : 'bids'} on this post
  </p>
  <div className="bids__rowActions">
    {open ? (
      <Link className="btn btn--primary btn--sm" to={`/tutor/bid/${post.id}`}>
        <RotateCcw />
        Bid again
      </Link>
    ) : (
      <span className="bids__hint">Filled by another tutor.</span>
    )}
  </div>
</BidRow>
```

**This is composition, and it's the better pattern.** A `variant` prop pushes
every difference inside the shared component, which then grows conditionals
forever. `children` keeps each variation where it belongs.

Same idea as `<Outlet />` in layouts (chapter 3) and `{children}` in providers
(chapter 5), at a smaller scale.

### The CSS custom property

```tsx
style={{ ['--accent' as string]: curriculumOf(post.students[0].curriculum).color }}
```

Sets a **CSS variable** inline, so the row's accent colour comes from the
curriculum:

```ts
export const CURRICULA: { id: CurriculumId; label: string; color: string }[] = [
  { id: 'bangla', label: 'Bangla Medium', color: 'var(--green-500)' },
  { id: 'english', label: 'English Medium', color: 'var(--blue-600)' },
  { id: 'british', label: 'British', color: 'var(--violet-500)' },
  { id: 'madrasha', label: 'Madrasha', color: 'var(--amber-500)' },
]
```

The CSS then uses it wherever it likes:

```css
.bids__row { border-left: 3px solid var(--accent); }
```

The `['--accent' as string]` dance is a TypeScript workaround — React's
`CSSProperties` type doesn't include arbitrary custom properties, so a computed
key with an assertion gets past it.

Note the value is itself `var(--green-500)`, a reference to another variable. CSS
resolves that chain at paint time, which is how the colours stay themeable from
one place.

### The anchor target

```tsx
<li id={`post-${post.id}`} ...>
```

This is what `#post-42` in a notification link scrolls to. The browser does it
natively — no JavaScript involved.

---

## 12.8 `AcceptedTab` and the hash highlight

```tsx
function AcceptedTab({
  engagements,
  loading,
  highlight,
}: {
  engagements: ApiEngagement[]
  loading: boolean
  /** The location hash, when a notification named one of these posts. */
  highlight: string
}) {
  if (loading && engagements.length === 0) return <p className="bids__loading">Loading…</p>

  if (engagements.length === 0) {
    return (
      <EmptyState
        title="No tuitions yet"
        body="When a guardian accepts your bid it appears here with their phone number and a thread to message them in."
        actionLabel="Find tuitions"
        actionTo="/tutor/tuitions"
      />
    )
  }

  return (
    <div className="bids__engagements">
      {engagements.map((e) => (
        <EngagementCard
          key={e.bid_id}
          engagement={e}
          home="/tutor"
          counterpartLabel="Guardian"
          highlighted={highlight === `#post-${e.post_id}`}
        />
      ))}
    </div>
  )
}
```

`if (loading && engagements.length === 0)` — the same "only show a spinner when
there's nothing to show" logic as `useAsync`'s `loading` field (chapter 7),
applied locally because this tab's data comes from a different fetch than the
page's main one.

`EngagementCard` is shared with the guardian's Updates page, which is why it
takes `home` and `counterpartLabel` — the same card, labelled from whichever
side is looking.

---

## 12.9 The saved rail

```tsx
<aside className="page__rail">
  <section className="card">
    <h2 className="card__title bids__cardTitle">
      Saved{saved.data?.length ? ` · ${saved.data.length}` : ''}
    </h2>
    {(saved.data?.length ?? 0) === 0 ? (
      <p className="t-meta">Bookmark a tuition from the board and it waits here.</p>
    ) : (
      <ul className="bids__savedList">
        {saved.data!.map((post) => (
          <li key={post.id}>
            <Link to={`/tutor/bid/${post.id}`}>
              <span>
                {classSummary(adaptTuition(post).students)} · {post.area}
              </span>
              <strong>{taka(post.budget)}</strong>
            </Link>
          </li>
        ))}
      </ul>
    )}
  </section>
</aside>
```

`saved.data!` — the non-null assertion, legitimate because the surrounding
branch already proved `saved.data?.length` is non-zero. TypeScript's narrowing
doesn't carry across the ternary boundary here, so the assertion stands in.

`Saved{...}` with no space is intentional: the count renders as `Saved · 3` and
the whole suffix vanishes when there's nothing saved.

The rail used to carry more:

```tsx
{/* The rail carries one thing now. Three states named Pending,
    Rejected and Accepted do not need a legend explaining them. */}
```

---

## 12.10 One more thoughtful detail

```tsx
// Declining one bid leaves the post open, and the API lets a tutor bid
// again — it resets the existing row rather than refusing a second
// one. A filled post is gone for good, because someone else was hired,
// and saying so is kinder than a button that answers 409.
const open = post.status !== 'filled'
```

```tsx
{open ? (
  <Link className="btn btn--primary btn--sm" to={`/tutor/bid/${post.id}`}>
    <RotateCcw />
    Bid again
  </Link>
) : (
  <span className="bids__hint">Filled by another tutor.</span>
)}
```

A button that always fails is worse than no button. The client knows the post is
filled, so it says so instead of offering an action that would return 409
Conflict.

> **A principle worth keeping:** don't offer an action the current state makes
> impossible. Disable it, or replace it with an explanation.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **URL state** | Keeping UI state in the query string so it's linkable and reloadable. |
| **Type predicate** | `(x): x is T` on a filter, so the result is narrowed. |
| **`as const`** | Infer the narrowest literal types from a literal. |
| **Numeric separator** | `60_000` — readability only. |
| **Composition with `children`** | A shell component with a slot, instead of a `variant` prop. |
| **CSS custom property** | `--name`, set inline and read by CSS. |
| **Anchor target** | An element `id` the browser scrolls to from `#id`. |

Next: [13 — Messaging](13-messaging.md)
