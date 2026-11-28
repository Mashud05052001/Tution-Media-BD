# 8 — Find Tuitions: the board a tutor browses

> Frontend: `src/tutor/pages/FindTuitions/FindTuitions.tsx`,
> `components/FilterPanel.tsx`, `components/TuitionCard.tsx`,
> `src/shared/data/tuitions.ts`
> Backend: `app/routers/tuitions.py`

This is the tutor's home screen: every open tuition, filterable, searchable,
with a bookmark on each card. It's the first chapter where everything from
chapters 2–7 is used at once.

---

## 8.1 The flow

```
FindTuitions  ──── filters (state) ────▶ FilterPanel   (dumb, controlled)
     │                                        │
     │        ◀──── onChange(next) ───────────┘
     │
     ├─ useDebounced(filters.q) ─────▶ q
     ├─ useAsync(loadProfile)  ──────▶ GET /profiles/tutor   (your subjects/areas)
     ├─ useAsync(loadBoard)    ──────▶ GET /tuitions?area=…&q=…&sort=…
     │
     ├─ adaptTuition(raw, mySubjects, myAreas) ──▶ display-ready Tuition[]
     │
     └──── tuition prop ─────────────▶ TuitionCard (one per post)
                                             │
                      onSavedChange(id, bool)│  POST/DELETE /tuitions/:id/save
                                             ▼
                                        applySaved → board.mutate
```

---

## 8.2 The page

```tsx
import { useCallback, useMemo, useState } from 'react'
import FilterPanel from './components/FilterPanel'
import TuitionCard from './components/TuitionCard'
import EmptyState from '@/shared/components/EmptyState/EmptyState'
import HiredBanner from '@/shared/components/HiredBanner/HiredBanner'
import { Filter, Search } from '@/shared/components/Icon/Icon'
import { api } from '@/shared/api/client'
import { useAsync, useDebounced } from '@/shared/api/hooks'
import { adaptTuition } from '@/shared/api/adapt'
import type { ApiTuition, ApiTutorProfile } from '@/shared/api/types'
import './FindTuitions.css'

export interface BoardFilters {
  areas: string[]
  curricula: string[]
  timeOfDay: string
  minBudget: number
  q: string
  sort: string
}

const EMPTY: BoardFilters = {
  areas: [],
  curricula: [],
  timeOfDay: '',
  minBudget: 0,
  q: '',
  sort: 'newest',
}

export default function FindTuitions() {
  const [filters, setFilters] = useState<BoardFilters>(EMPTY)
  const [drawerOpen, setDrawerOpen] = useState(false)
```

**One state object for six filters**, rather than six `useState` calls. That's
the right call here: they always travel together — to `FilterPanel` as a prop,
into the cache key, into `activeCount`. Six separate values would mean six props
and six setters.

The trade-off is that updating one requires copying the rest:

```tsx
setFilters((f) => ({ ...f, q: e.target.value }))
```

`EMPTY` is declared at **module scope**, outside the component. Two reasons: it's
created once instead of per render, and it's the single definition of "no
filters" — `FilterPanel`'s Clear button rebuilds the same shape.

### The two fetches

```tsx
  // The tutor's own subjects and areas drive the green chips and the
  // "Matches you" badge — the API does not compute those, they are per viewer.
  const loadProfile = useCallback(
    (signal: AbortSignal) => api<ApiTutorProfile>('/profiles/tutor', { signal }),
    [],
  )
  const profile = useAsync(loadProfile, { key: 'profile:tutor' })
```

`[]` deps — this fetcher closes over nothing, so it's created once and the
effect runs once.

`key: 'profile:tutor'` is shared with `TutorProfile` and `TeachingProfile`
(chapter 7), so your own profile is fetched once per session no matter how you
move around.

```tsx
  // Only the typed query is debounced. Clicking a filter is a single, decided
  // action and should fetch at once; typing is not, and firing a board request
  // per keystroke made the search box the slowest thing on the page.
  const q = useDebounced(filters.q.trim(), 300)

  // Depends on the individual filter values rather than the `filters` object,
  // so a state update that leaves them unchanged — a keystroke that the
  // debounce has not released yet — does not restart the fetch.
  const { areas, curricula, timeOfDay, minBudget, sort } = filters
  const loadBoard = useCallback(
    (signal: AbortSignal) =>
      api<ApiTuition[]>('/tuitions', {
        signal,
        params: {
          area: areas,
          curriculum: curricula,
          time_of_day: timeOfDay || undefined,
          min_budget: minBudget || undefined,
          q: q || undefined,
          sort,
          limit: 30,
        },
      }),
    [areas, curricula, timeOfDay, minBudget, q, sort],
  )
  const board = useAsync(loadBoard, {
    key: `board:${JSON.stringify([areas, curricula, timeOfDay, minBudget, q, sort])}`,
  })
```

Three things here are each load-bearing, and chapter 7 explained why; this is
where you see them cooperating.

**1. Destructuring before the `useCallback`.** `filters` is a new object on
every keystroke. If `loadBoard` depended on `[filters]`, the debounce would
achieve nothing — a new `loadBoard` every keystroke means the effect re-runs
every keystroke. Destructuring down to primitives makes the dependency array
compare values.

**2. The debounced `q`, not `filters.q`.** The input renders `filters.q`
(instant), the fetch uses `q` (settled). Two different variables on purpose.

**3. `|| undefined` on the optional params.** `client.ts` drops `undefined`, so
"no filter" produces no query parameter. `minBudget || undefined` converts `0`
to `undefined`; `timeOfDay || undefined` converts `''`.

The key — `JSON.stringify([...])` — produces a deterministic string from all six
values, so the same filter combination always maps to the same cache entry.
Revisit a filter you've used and the results appear instantly.

### The backend that answers it

`app/routers/tuitions.py`:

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
    # A hired tuition is no longer biddable, so it has no place on the board.
    stmt = (
        select(TuitionPost)
        .options(*_loaded())
        .where(TuitionPost.status != PostStatus.filled)
    )

    if area:
        stmt = stmt.join(TuitionPost.area).where(
            func.lower(Area.name).in_([a.lower() for a in area])
        )
    if min_budget:
        stmt = stmt.where(TuitionPost.budget >= min_budget)
    if time_of_day:
        stmt = stmt.where(TuitionPost.time_of_day == time_of_day)
    if curriculum:
        # A post matches if *any* of its students is on that curriculum.
        stmt = stmt.where(
            TuitionPost.students.any(Student.curriculum.in_(curriculum))
```

Two details that matter to the frontend:

- **`viewer: OptionalUser`** — this endpoint works signed out too. That's what
  lets `saved` and `my_bid` be per-viewer fields on a shared list.
- **`status != filled`** — a hired tuition silently vanishes from the board.
  Which is exactly the problem `HiredBanner` exists to solve: the tutor who won
  it would otherwise get no acknowledgement anywhere on their home screen.

```tsx
<main className="find__main">
  {/* A filled tuition drops off the board, so without this the board is
      the one screen that says nothing about a win. Renders nothing until
      there is one, and the tutor can put it away. */}
  <HiredBanner />
```

---

## 8.3 Optimistic bookmarking

```tsx
  const { mutate: mutateBoard } = board

  /**
   * Reflect a toggled bookmark in place.
   *
   * The server answers 204 with no body, so there is nothing to read back and
   * nothing to reconcile — refetching all thirty cards to repaint one star was
   * pure latency. TuitionCard reports what it set, and only that card changes.
   */
  const applySaved = useCallback(
    (id: string, saved: boolean) => {
      // The card carries the adapted string id; the cached rows are the raw
      // API shape, whose id is a number.
      mutateBoard((current) =>
        (current ?? []).map((t) => (String(t.id) === id ? { ...t, saved } : t)),
      )
    },
    [mutateBoard],
  )
```

### `const { mutate: mutateBoard } = board`

Destructuring **with renaming**. `mutate` becomes `mutateBoard`. Done partly for
readability, and partly because `applySaved`'s dependency array should list the
specific function it uses — not `board`, which is a brand-new object every
render and would make `useCallback` pointless.

`NotificationsProvider` spells out the same reasoning:

```tsx
// Pulled out because every callback below depends on these and not on the
// whole object, which is new on each render.
const { reload: reloadNotes, mutate: mutateNotes, loading } = notes
```

### The `String(t.id) === id` line

A small but instructive wart. The raw `ApiTuition.id` is a `number`; `adapt.ts`
converts it to a string for display:

```ts
return {
  id: String(t.id),
  ...
```

So the card holds `"42"` and the cache holds `42`. `String(t.id) === id`
bridges the two. (`==` would also work — it coerces — but `===` plus an explicit
conversion is clearer about what's happening.)

### The card side

`TuitionCard.tsx`:

```tsx
/**
 * Flip the bookmark immediately, then persist.
 *
 * The write is a 204 with nothing to read back, so waiting on it before
 * showing the result only exposed the round trip. If it fails it goes back.
 */
async function toggleSaved() {
  const next = !tuition.saved
  onSavedChange?.(tuition.id, next)
  try {
    await api(`/tuitions/${tuition.id}/save`, { method: next ? 'POST' : 'DELETE' })
  } catch (err) {
    onSavedChange?.(tuition.id, !next)
    console.error('[board] could not change the bookmark', err)
  }
}
```

The **optimistic update** pattern, in its simplest complete form:

1. Compute what the new state should be: `const next = !tuition.saved`.
2. Apply it immediately: `onSavedChange?.(tuition.id, next)`.
3. Send the request.
4. On failure, **revert**: `onSavedChange?.(tuition.id, !next)`.

The star flips in under a millisecond instead of after a 200ms round trip. On a
slow connection in Sylhet that's the difference between an app that feels
responsive and one that feels broken.

`onSavedChange?.()` — optional chaining on a **function call**. If the prop
wasn't passed, nothing happens instead of a crash. That matters because
`BidPreview` renders `<FindTuitions />` without one... actually it renders the
whole page, which does pass it. But the prop is typed optional, so the component
has to handle its absence, and `?.` is how.

The method flips with the intent:

```tsx
method: next ? 'POST' : 'DELETE'
```

POST to save, DELETE to unsave. Both return 204.

Failure logs to the console rather than showing an error. A deliberate call: a
failed bookmark is a minor inconvenience, the star visibly snaps back, and an
error banner for it would be more disruptive than the problem.

---

## 8.4 Deriving the view models

```tsx
  const tuitions = useMemo(
    () =>
      (board.data ?? []).map((t) =>
        adaptTuition(t, profile.data?.subjects ?? [], profile.data?.areas ?? []),
      ),
    [board.data, profile.data],
  )
```

`useMemo` here because this runs over up to 30 posts, each with several
students, doing string lowercasing and set lookups — and because `tuitions` is
re-derived on *every* render, including ones caused by typing in the search box.

`(board.data ?? [])` — `data` is `null` before the first response. `?? []` means
the rest of the component can treat it as an array unconditionally.

`profile.data?.subjects ?? []` — two different guards stacked. `?.` handles
`profile.data` being `null`; `?? []` handles `subjects` being absent. The board
renders fine before the profile arrives, just without the green "matches you"
highlighting, which fills in when it does.

### What `adaptTuition` adds

```ts
export function adaptTuition(
  t: ApiTuition,
  tutorSubjects: string[] = [],
  tutorAreas: string[] = [],
): Tuition {
  const students = t.students.map((s) => adaptStudent(s, tutorSubjects))
  const areaMatches = tutorAreas.some((a) => a.toLowerCase() === t.area.toLowerCase())
  const anySubjectMatches = students.some((s) => s.matchedSubjects.length > 0)

  return {
    id: String(t.id),
    code: t.code,
    area: t.area,
    address: t.address,
    postedLabel: timeAgo(t.created_at),
    students,
    isMatch: areaMatches && anySubjectMatches,
    days: dayLabels(t.days),
    duration: durationLabel(t.duration_hours),
    timeOfDay: t.time_of_day,
    salary: taka(t.budget),
    bidCountLabel: plural(t.bid_count, 'bid placed', 'bids placed'),
    genderPref: t.gender_pref,
    note: t.note ?? '',
    saved: t.saved,
    bid: t.my_bid ? adaptBid(t.my_bid) : undefined,
  }
}
```

The comment above it explains the division of labour:

```
Tutor-facing card. `tutorSubjects` and `tutorAreas` come from the signed-in
tutor's profile and drive the green subject chips and the "Matches you"
badge — the API does not compute those, since they are per viewer.
```

`isMatch` requires **both** an area match and a subject match. A physics tutor
in Zindabazar seeing a physics post in Khadimnagar isn't a match — the commute
is the point.

Chapter 15 covers this file properly.

---

## 8.5 `activeCount` — derived, never stored

```tsx
  const activeCount =
    filters.areas.length +
    filters.curricula.length +
    (filters.timeOfDay ? 1 : 0) +
    (filters.minBudget > 0 ? 1 : 0) +
    (filters.q.trim() ? 1 : 0)
```

Not memoised, because it's five additions — cheaper to compute than to cache.
Not state, because storing it would mean updating it in five places and
eventually getting it wrong.

It's used for three different things, which is why it's worth naming at all:

```tsx
<FilterPanel filters={filters} onChange={setFilters} activeCount={activeCount} />
```

```tsx
{activeCount > 0 && <span className="find__filterCount">{activeCount}</span>}
```

```tsx
) : activeCount > 0 ? (
  <EmptyState title="No tuitions match these filters" ... />
) : (
  <EmptyState title="No tuitions posted yet" ... />
)}
```

That last use is the thoughtful one. "No results, try widening your filters" is
wrong and slightly insulting when the user set no filters:

```tsx
/* Nothing is filtered, so the board is genuinely empty — telling
   someone to widen filters they never set reads as a fault in the
   app rather than an empty marketplace. */
<EmptyState
  title="No tuitions posted yet"
  body="New posts appear here the moment a guardian publishes one. Finish your teaching profile so you are ready to bid."
  actionLabel="Complete your profile"
  actionTo="/tutor/setup"
/>
```

---

## 8.6 The CSS-only mobile drawer

```tsx
<input
  type="checkbox"
  id="filter-drawer"
  className="find__drawerToggle"
  checked={drawerOpen}
  onChange={(e) => setDrawerOpen(e.target.checked)}
/>

<aside className="find__side">
  <div className="find__drawerBar">
    <span>Filters</span>
    <label className="find__drawerClose" htmlFor="filter-drawer" aria-label="Close filters">
      ...
    </label>
  </div>

  <FilterPanel filters={filters} onChange={setFilters} activeCount={activeCount} />

  <label className="find__drawerApply" htmlFor="filter-drawer">
    Show {tuitions.length} results
  </label>
</aside>

<label className="find__scrim" htmlFor="filter-drawer" aria-hidden="true" />
```

This is the **checkbox hack**. A hidden checkbox holds the open/closed state, and
`<label htmlFor="filter-drawer">` elements toggle it — clicking a label toggles
its associated input, which is native HTML behaviour. CSS then does:

```css
.find__drawerToggle:checked ~ .find__side { transform: translateX(0); }
```

The `~` is the general sibling combinator: "a `.find__side` that follows a
checked `.find__drawerToggle`".

Why bother, when React could do this with state? Because the panel slides in a
CSS transition, and the browser handles that on the compositor thread — no React
re-render per frame. Four different elements (the Filters button, the close X,
the scrim, the Apply button) all toggle it with zero JavaScript.

The checkbox *is* wired to React state as well:

```tsx
checked={drawerOpen}
onChange={(e) => setDrawerOpen(e.target.checked)}
```

That makes it a controlled input (chapter 9), keeping React's idea of the state
and the DOM's in agreement — necessary because `checked` without `onChange`
would make it unchangeable.

---

## 8.7 `FilterPanel` — a fully controlled child

```tsx
import { AREAS, CURRICULA, SORTS, TIMES } from '@/shared/data/tuitions'
import type { BoardFilters } from '../FindTuitions'
import './FilterPanel.css'

interface Props {
  filters: BoardFilters
  onChange: (next: BoardFilters) => void
  activeCount: number
}

/** Maps the sort labels shown in the sidebar onto the API's sort values. */
const SORT_VALUE: Record<string, string> = {
  Newest: 'newest',
  'Highest Pay': 'pay',
  'Most Bids': 'most_bids',
  'Fewest Bids': 'fewest_bids',
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
}

export default function FilterPanel({ filters, onChange, activeCount }: Props) {
  const patch = (next: Partial<BoardFilters>) => onChange({ ...filters, ...next })
```

**No state at all.** It receives `filters`, and reports changes through
`onChange`. The parent owns everything.

### `patch` — a tiny helper that removes a lot of noise

```tsx
const patch = (next: Partial<BoardFilters>) => onChange({ ...filters, ...next })
```

`Partial<T>` is a TypeScript utility type: every field of `T`, but optional. So
`patch({ sort: 'pay' })` means "keep everything, change `sort`", and expands to:

```tsx
onChange({ ...filters, sort: 'pay' })
```

Without it, every one of the eight or so handlers would spell out the spread.

### `toggle` — a generic helper

```tsx
function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
}
```

Add if absent, remove if present. Generic `<T>` so it works for area strings and
curriculum ids alike. Both paths return a **new array** — never `push` or
`splice` (chapter 2).

```tsx
onChange={() => patch({ areas: toggle(filters.areas, area) })}
```

### "All areas" as a checkbox

```tsx
<label className="fopt">
  <input
    type="checkbox"
    className="fopt__input"
    checked={filters.areas.length === 0}
    onChange={() => patch({ areas: [] })}
  />
  <span className="fopt__label">All areas</span>
  <span className="fopt__mark" aria-hidden="true" />
</label>
```

`checked` is derived — an empty array *means* "all areas". Clicking it clears
the list. There is no separate "all" flag to keep in sync with the list, which
is a small design decision that removes a whole class of bug.

### The label-to-value mapping

```tsx
const SORT_VALUE: Record<string, string> = {
  Newest: 'newest',
  'Highest Pay': 'pay',
  'Most Bids': 'most_bids',
  'Fewest Bids': 'fewest_bids',
}
```

The user sees "Highest Pay"; the API wants `pay`. Keeping them separate means
you can change the wording without touching the API contract, and translate it
later without breaking anything.

```tsx
{SORTS.map((label) => (
  <label key={label} className="fopt fopt--solid">
    <input
      type="radio"
      name="sort"
      className="fopt__input"
      checked={filters.sort === SORT_VALUE[label]}
      onChange={() => patch({ sort: SORT_VALUE[label] })}
    />
    <span className="fopt__label">{label}</span>
    ...
```

### Data from a module, not a fetch

```ts
// src/shared/data/tuitions.ts
export const AREAS = [
  'Zindabazar', 'Bandar Bazar', 'Chowhatta', 'Ambarkhana', 'Subid Bazar',
  'Uposhohor', 'Mirabazar', 'Kumarpara', 'Rikabibazar', 'Lamabazar',
  'Shibganj', 'Tilagarh', 'Pathantula', 'Akhalia', 'Majortila',
  'Modina Market', 'Shahi Eidgah', 'Sobhanighat', 'Dargah Mahalla', 'Khadimnagar',
]
```

with a comment that explains why this is safe:

```
Sylhet city, roughly centre outwards.

These seed the pickers; the API accepts anything typed and creates the area
on first use, so somewhere not listed still works and the list can grow
without a release. Posts created before the move still carry their old area
name — nothing here rewrites them.
```

The list is a **convenience, not a constraint**. The backend accepts any area
string. That's why `PostTuition` uses a `<datalist>` (a suggesting text input)
rather than a `<select>`:

```tsx
<input className="gpost__combo" name="area" list="area-options" ... />
<datalist id="area-options">
  {AREAS.map((area) => (
    <option key={area} value={area} />
  ))}
</datalist>
```

### Styling a native control

```tsx
<label className="fopt">
  <input type="checkbox" className="fopt__input" ... />
  <span className="fopt__label">{area}</span>
  <span className="fopt__mark" aria-hidden="true" />
</label>
```

The real `<input>` is visually hidden (not `display: none`, which would remove
it from the tab order). The `<span className="fopt__mark">` is the visible box,
styled by CSS off the input's state:

```css
.fopt__input:checked ~ .fopt__mark { ... }
.fopt__input:focus-visible ~ .fopt__mark { ... }
```

Because the input is inside the `<label>`, clicking anywhere on the row toggles
it, and keyboard navigation and screen readers still work correctly. This is the
accessible way to style checkboxes, and it's used consistently across
`FilterPanel`, `DayPicker` and the chip rows in `PostTuition`.

### The range slider

```tsx
<legend className="fpanel__legend">
  Minimum pay
  <span className="fpanel__value">
    {filters.minBudget === 0 ? 'Any' : `৳${filters.minBudget.toLocaleString('en-US')}+`}
  </span>
</legend>
<input
  type="range"
  className="fpanel__range"
  min={0}
  max={12000}
  step={500}
  value={filters.minBudget}
  aria-label="Minimum monthly pay"
  onChange={(e) => patch({ minBudget: Number(e.target.value) })}
/>
```

`e.target.value` is **always a string**, even for `type="range"` and
`type="number"`. `Number(...)` converts. Forget it and `minBudget` becomes
`"3000"`, which then fails `minBudget > 0` comparisons in surprising ways.

`toLocaleString('en-US')` adds thousands separators: `5000` → `"5,000"`.

> Note that this slider is **not** debounced. Dragging it fires a request per
> step. That's a reasonable gap to be aware of — `useDebounced` could wrap it
> the same way it wraps `q`, if it ever becomes a problem.

---

## 8.8 `TuitionCard`

```tsx
/**
 * One post on the board.
 *
 * Carries what a tutor scans for and nothing else: what is being taught, where,
 * when, and for how much. The reference code, the street address, the
 * guardian's note and the gender preference were all on here too — four more
 * things to read past on every card, when every one of them is a detail you
 * want *after* deciding a tuition is worth opening. They are on the bid screen,
 * which is one tap away.
 */
export default function TuitionCard({ tuition, onSavedChange }: Props) {
```

A design note worth absorbing: the card answers "is this worth opening?", not
"should I take this job?". Those are different questions needing different
amounts of information.

### Sorting the subject chips

```tsx
const title = tuition.students.map((s) => s.classLabel).join(' + ')
// Every subject across the students, with the tutor's own listed first so
// the reason a post matches is the first thing read.
const mine = new Set(tuition.students.flatMap((s) => s.matchedSubjects))
const subjects = [...new Set(tuition.students.flatMap((s) => s.subjects))].sort(
  (a, b) => Number(mine.has(b)) - Number(mine.has(a)),
)
```

Four JavaScript things in three lines:

- **`.flatMap()`** — map then flatten one level. Each student has an array of
  subjects; this produces one combined array.
- **`new Set(array)`** — de-duplicates. Two siblings both doing Physics should
  show one Physics chip.
- **`[...set]`** — spread back into an array, because `Set` has no `.sort()`.
- **The sort comparator** — `Number(true)` is `1`, `Number(false)` is `0`. So
  `Number(mine.has(b)) - Number(mine.has(a))` is `1 - 0 = 1` when `b` is yours
  and `a` isn't, which sorts `b` first. Yours float to the top.

`mine` is a `Set` rather than an array because `.has()` is O(1) while
`.includes()` is O(n), and it's called once per subject per render.

Then rendered:

```tsx
<ul className="tcard__subjects">
  {subjects.slice(0, 5).map((subject) => (
    <li key={subject} className={`chip${mine.has(subject) ? ' chip--mine' : ''}`}>
      {subject}
    </li>
  ))}
  {subjects.length > 5 && <li className="chip chip--more">+{subjects.length - 5}</li>}
</ul>
```

Cap at five, then "+3". Keeps every card the same height.

### The status lookup

```tsx
const BID_STATUS_LABEL: Record<Bid['status'], string> = {
  pending: 'Bid placed',
  shortlisted: 'Shortlisted',
  accepted: 'Accepted',
  declined: 'Declined',
}
```

```tsx
{tuition.bid ? (
  <span className={`tcard__placed tcard__placed--${tuition.bid.status}`}>
    {BID_STATUS_LABEL[tuition.bid.status]} · {tuition.bid.amount}
  </span>
) : (
  <Link className="btn btn--primary btn--sm" to={`/tutor/bid/${tuition.id}`}>
    Place bid
    <ArrowRight />
  </Link>
)}
```

`Record<Bid['status'], string>` means TypeScript will refuse to compile if a new
status is added to the union and not to the table. That's a lookup table that
cannot silently fall out of date.

The status also becomes part of the class name —
`tcard__placed--accepted` — so colour is a CSS concern, not a JavaScript one.

### The save button, done accessibly

```tsx
<button
  type="button"
  className={`tcard__save${tuition.saved ? ' is-on' : ''}`}
  aria-pressed={tuition.saved}
  aria-label={tuition.saved ? 'Remove from saved' : 'Save this tuition'}
  onClick={toggleSaved}
>
  <Bookmark filled={tuition.saved} />
</button>
```

- **`type="button"`** — essential. The HTML default is `type="submit"`, so a
  button inside a form submits it. This one isn't in a form, but the habit
  prevents a real bug elsewhere. Your code sets it everywhere, including
  `PostTuition`'s Next/Back buttons, which *are* in a form.
- **`aria-pressed`** — tells a screen reader this is a toggle and its state.
- **`aria-label`** — the button's only visible content is an icon, which a
  screen reader can't read. The label changes with state, so it describes the
  action rather than the state.

---

## 8.9 Five render states, one expression

```tsx
{board.error ? (
  <EmptyState
    title="Could not load tuitions"
    body={board.error}
    actionLabel="Try again"
    actionTo="/tutor/tuitions"
  />
) : board.loading ? (
  <div className="find__list">
    {[0, 1, 2].map((i) => (
      <div key={i} className="find__skeleton" aria-hidden="true" />
    ))}
  </div>
) : tuitions.length > 0 ? (
  <div className="find__list">
    {tuitions.map((tuition) => (
      <TuitionCard key={tuition.id} tuition={tuition} onSavedChange={applySaved} />
    ))}
  </div>
) : activeCount > 0 ? (
  <EmptyState title="No tuitions match these filters" ... />
) : (
  <EmptyState title="No tuitions posted yet" ... />
)}
```

| Priority | Condition | Shown |
|---|---|---|
| 1 | `board.error` | Error + retry |
| 2 | `board.loading` | Three skeleton blocks |
| 3 | `tuitions.length > 0` | The cards |
| 4 | `activeCount > 0` | "Nothing matches your filters" |
| 5 | — | "Nothing posted yet" |

**Skeletons rather than a spinner.** Three grey blocks the size of real cards,
so when the data lands the page doesn't jump. `aria-hidden="true"` because
there's nothing to announce — the live region above handles that:

```tsx
<p className="find__count">
  {board.loading ? (
    'Loading…'
  ) : (
    <>
      <strong>{tuitions.length}</strong>{' '}
      {tuitions.length === 1 ? 'tuition' : 'tuitions'} open
    </>
  )}
</p>
```

Note `{' '}` — an explicit space. JSX strips whitespace around newlines, so
without it you'd get `30tuitions`. You'll see this throughout the codebase
wherever a line break falls between two inline values.

And note `board.loading`, not `board.refreshing` — a filter change keeps the old
cards on screen while the new ones load, instead of blanking the list (chapter 7).

---

## 8.10 What to take from this chapter

1. **One state object for things that travel together**, destructured into
   primitives wherever dependency arrays are involved.
2. **Debounce typing, not clicking.** A click is a decision; a keystroke isn't.
3. **Optimistic updates for small, predictable changes**, with an explicit
   revert.
4. **Derive, don't store** — `activeCount`, `isMatch`, `tuitions`.
5. **Dumb child, smart parent.** `FilterPanel` has no state; `FindTuitions` owns
   everything and `FilterPanel` is trivially testable as a result.
6. **Let CSS do what CSS can do** — the drawer, the checkbox styling, the status
   colours.
7. **Empty states are content.** Five branches, each saying something true and
   useful.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **`Partial<T>`** | TypeScript utility: all fields of `T`, optional. |
| **Destructuring with rename** | `const { mutate: mutateBoard } = board` |
| **`.flatMap()`** | Map then flatten one level. |
| **`Set`** | De-duplicated collection with O(1) `.has()`. |
| **Sort comparator** | `(a, b) => number`; negative keeps `a` first. |
| **Checkbox hack** | A hidden checkbox + `<label htmlFor>` for CSS-only toggles. |
| **`<datalist>`** | Suggestions on a free-text input. |
| **`{' '}`** | An explicit JSX space across a line break. |
| **Skeleton** | Grey placeholder shaped like the real content. |
| **`aria-pressed`** | Marks a toggle button and its state. |
| **`type="button"`** | Stops a button inside a form from submitting it. |

Next: [9 — Placing a bid](09-placing-a-bid.md)
