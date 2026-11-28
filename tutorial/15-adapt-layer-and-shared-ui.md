# 15 — The adapt layer and the shared UI kit

> Files: `src/shared/api/adapt.ts`, `src/shared/api/types.ts`,
> `src/shared/types.ts`, `src/shared/components/**`

Two boundaries hold this codebase together: one between **wire data and view
data**, and one between **pages and reusable components**. This chapter covers
both.

---

## 15.1 Two type files, on purpose

`src/shared/api/types.ts`:

```ts
/**
 * Wire shapes, exactly as the API sends them (snake_case).
 *
 * Kept separate from shared/types.ts, which describes what the components
 * render. adapt.ts converts between the two — that is where raw numbers
 * become the display strings the cards were built around.
 */
```

`src/shared/types.ts`:

```ts
/**
 * Every field is display-ready. Nothing here is computed at runtime — this is
 * a design snapshot, so numbers arrive already formatted.
 */
export interface Tuition {
  id: string
  code: string
  area: string
  /** Street-level location, so a tutor can judge the commute before bidding. */
  address: string
  postedLabel: string
  students: Student[]
  isMatch: boolean
  /** The exact weekdays, Saturday-first as the week runs in Bangladesh. */
  days: string[]
  duration: string
  timeOfDay: TimeOfDay
  salary: string
  bidCountLabel: string
  genderPref: GenderPref
  note: string
  saved: boolean
  bid?: Bid
}
```

Compare field by field:

| Wire (`ApiTuition`) | View (`Tuition`) |
|---|---|
| `id: number` | `id: string` |
| `budget: 5000` | `salary: "৳5,000"` |
| `created_at: "2026-10-07T09:12:00Z"` | `postedLabel: "2h ago"` |
| `duration_hours: 1.5` | `duration: "1.5h/day"` |
| `days: ['sat','mon']` | `days: ['Sat','Mon']` |
| `bid_count: 3` | `bidCountLabel: "3 bids placed"` |
| — | `isMatch: true` |
| `my_bid: ApiBid \| null` | `bid?: Bid` |

The naming convention is the signpost: **snake_case means raw, camelCase means
rendered.** Seeing `t.bid_count` tells you instantly you're holding API data;
`tuition.bidCountLabel` tells you it's ready to print.

---

## 15.2 The formatters

```ts
export function taka(amount: number): string {
  return `৳${amount.toLocaleString('en-US')}`
}

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  const minutes = Math.round((Date.now() - then) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'yesterday' : `${days}d ago`
}

export function durationLabel(hours: number): string {
  const n = hours % 1 === 0 ? hours : hours.toFixed(1)
  return `${n}h/day`
}

export function dayLabels(days: ApiWeekday[]): string[] {
  return days.map((d) => DAY_LABEL[d])
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}
```

`taka` — `toLocaleString('en-US')` gives `5,000`. Pinned to a locale on purpose,
so a user with a different browser locale still sees the same separators as
everyone else in the product.

`timeAgo` — four bands, coarsening as things get older. Nobody cares that
something was posted 2,847 minutes ago.

> `timeAgo` reads `Date.now()` **at render time**. A "2h ago" label is a snapshot
> — it won't tick to "3h ago" on its own unless something re-renders. For a
> polling app that's usually fine, since polling causes re-renders anyway.

`durationLabel` — `1.5 % 1` is `0.5`, so it's not whole → `"1.5h/day"`. `2 % 1`
is `0`, so it's whole → `"2h/day"`, not `"2.0h/day"`.

`DAY_LABEL` is the lookup:

```ts
const DAY_LABEL: Record<ApiWeekday, string> = {
  sat: 'Sat', sun: 'Sun', mon: 'Mon', tue: 'Tue',
  wed: 'Wed', thu: 'Thu', fri: 'Fri',
}
```

Typed by `Record<ApiWeekday, string>`, so adding a weekday to the union forces
you to add it here.

**All of these are pure functions.** Same input, same output, no side effects.
Which means they're trivially testable, and they can be called from anywhere —
`TopBar` uses `timeAgo` directly on a notification, `Messages` uses
`initialsOf` on a thread, without going through a full adapter.

---

## 15.3 Per-viewer computation

```ts
function adaptStudent(s: ApiStudent, tutorSubjects: string[]): Student {
  const mine = new Set(tutorSubjects.map((x) => x.toLowerCase()))
  return {
    classLabel: s.class_label,
    curriculum: s.curriculum,
    medium: s.medium,
    gender: s.gender,
    subjects: s.subjects,
    matchedSubjects: s.subjects.filter((x) => mine.has(x.toLowerCase())),
  }
}
```

`matchedSubjects` — the intersection of what this student needs and what the
signed-in tutor teaches. Case-insensitive via `.toLowerCase()` on both sides,
and a `Set` for O(1) lookups.

```ts
/**
 * Tutor-facing card. `tutorSubjects` and `tutorAreas` come from the signed-in
 * tutor's profile and drive the green subject chips and the "Matches you"
 * badge — the API does not compute those, since they are per viewer.
 */
export function adaptTuition(
  t: ApiTuition,
  tutorSubjects: string[] = [],
  tutorAreas: string[] = [],
): Tuition {
  const students = t.students.map((s) => adaptStudent(s, tutorSubjects))
  const areaMatches = tutorAreas.some((a) => a.toLowerCase() === t.area.toLowerCase())
  const anySubjectMatches = students.some((s) => s.matchedSubjects.length > 0)

  return {
    ...
    isMatch: areaMatches && anySubjectMatches,
    ...
  }
}
```

### Why the client computes this

The API serves one tuition list to everybody. Matching is per viewer, so the
server would have to either compute it per request (a join against the viewer's
profile on every row) or return it unmatched and let the client decide.

The client already has the profile — it's cached under `profile:tutor` — so this
is cheap and the list stays cacheable.

**Default parameters** (`= []`) mean the same function serves callers who have no
tutor profile:

```tsx
// TuitionBids.tsx — the guardian viewing their own post
const view = useMemo(() => (post.data ? adaptTuition(post.data) : null), [post.data])
```

```tsx
// MyBids.tsx — just needs the formatted students
classSummary(adaptTuition(post).students)
```

No matching computed, nothing breaks.

---

## 15.4 The three adapters

```ts
/** Guardian-facing card for their own post. */
export function adaptPostedTuition(t: ApiTuition): PostedTuition {
  return {
    ...
    bidCountLabel:
      t.bid_count === 0 ? 'No bids yet' : plural(t.bid_count, 'bid received', 'bids received'),
    bidCount: t.bid_count,
    status: t.status,
    genderPref: t.gender_pref,
  }
}
```

Same `ApiTuition` in, a different view type out — because a guardian looking at
their own post cares about different things than a tutor browsing it.

Note it keeps **both** `bidCountLabel` (for display) and `bidCount` (for logic).
When a number is needed for comparisons as well as display, carrying both is
better than parsing the string back.

```ts
/** One received bid, as the guardian compares them. */
export function adaptTutorBid(b: ApiBidWithTutor, budget: number): TutorBid {
  const delta = b.amount - budget
  const vsBudget =
    delta === 0
      ? 'Matches your budget'
      : delta < 0
        ? `${taka(-delta)} below budget`
        : `${taka(delta)} above budget`
  ...
}
```

`vsBudget` requires a second argument — the comparison only exists in relation
to the post. A good reminder that an adapter can take context, not just a row.

The graceful-absence handling all lives here:

```ts
institution: b.tutor.institution ?? '',
rating: b.tutor.rating != null ? b.tutor.rating.toFixed(1) : '—',
reviews: plural(b.tutor.review_count, 'review', 'reviews'),
experience:
  b.tutor.experience_years != null
    ? `${b.tutor.experience_years} yrs teaching`
    : 'New tutor',
message: b.message ?? '',
```

**Nulls are resolved at the boundary**, so components never write
`{tutor.institution ?? 'Not listed'}` inline. One place to change the wording.

---

## 15.5 Why this layer exists at all

The honest origin story is in the file header:

```
Converts wire shapes into the view models the components already render.

The cards were built against pre-formatted strings — `৳5,000`, `2h ago`,
`1.5h/day`. Rather than rewrite every component, the formatting happens
once here, at the boundary.
```

The components were designed first, against mock data. When the real API
arrived, the choice was: rewrite twenty components, or write one adapter.

That's a pragmatic origin, but the result is good architecture:

| Benefit | Why |
|---|---|
| Components stay dumb | They print strings. No dates, no currency, no pluralisation. |
| Formatting is consistent | One `taka`, so every amount looks the same. |
| API changes are contained | `budget` → `monthly_budget` is a one-line change in `adapt.ts`. |
| Easy to test | Pure functions in, plain objects out. |
| Per-viewer logic has a home | Not scattered through render functions. |

**The cost:** two type definitions per concept, kept in sync by hand. For an app
this size, worth it.

> It isn't universal. `MyBids`, `Messages` and `Updates` render `ApiEngagement`,
> `ApiMessage` and `ApiThread` **directly**, because those have no formatting to
> speak of. The adapter is for things the cards were built around — not a rule
> that everything must be adapted.

---

## 15.6 The shared component kit

`src/shared/components/` holds the reusable pieces. Three tiers:

**Tier 1 — pure presentation, zero state:**

```
EmptyState   — title, body, optional action link
Tabs         — generic tab row
PageHeader   — title, optional back link, optional action
Stepper      — the four-step progress bar
Icon         — the whole icon set
```

**Tier 2 — form controls that plug into `FormData`:**

```
DayPicker       — seven checkboxes named `days`
SubjectPicker   — a tag input exposing hidden inputs
StudentList     — renders students, optionally highlighting matches
```

**Tier 3 — self-contained features that fetch their own data:**

```
TopBar          — reads useAuth + useNotifications
BottomNav       — reads useNotifications
HiredBanner     — does its own useAsync
EngagementCard  — shared by both roles' activity pages
```

The split is about **who owns the data**. Tier 1 owns nothing. Tier 2 owns its
own interaction state but hands results out through the DOM. Tier 3 reaches into
Context or fetches.

---

## 15.7 The icon set

```tsx
/**
 * One stroked icon set at a single weight, so nothing in the app depends on
 * emoji — which render differently on every OS and read as a prototype.
 */

interface IconProps {
  className?: string
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

/**
 * Every icon carries `ico`, which sizes it to the surrounding text.
 *
 * Without a floor, an icon dropped into a container that forgot to size it
 * renders at the SVG's intrinsic size — a 300px clock face in the middle of a
 * card, which is exactly what happened. A container that wants a different
 * size still wins: `.thing svg { width: 14px }` outranks a single class.
 */
function Svg({ className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={className ? `ico ${className}` : 'ico'}
      viewBox="0 0 24 24"
      aria-hidden="true"
      {...stroke}
    >
      {children}
    </svg>
  )
}

export function MapPin(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </Svg>
  )
}
```

### `stroke="currentColor"`

The single most useful SVG trick. `currentColor` means "whatever `color` this
element inherits", so an icon automatically matches its surrounding text — in a
primary button, in a danger button, on hover, in a disabled state. No icon
variants, no CSS per context.

### `{...stroke}` and `{...props}`

JSX spread. `{...stroke}` expands the shared object into attributes.
`{...props}` forwards whatever the caller passed down to `Svg`.

`strokeLinecap: 'round' as const` — without `as const`, TypeScript widens the
type to `string`, which doesn't match the SVG attribute's expected union. `as
const` pins it to the literal `'round'`.

### `IconProps & { children: ReactNode }`

`&` is an **intersection type** — an object satisfying both. `Svg` takes
everything an icon takes, plus children.

### The sizing lesson

The comment records a real bug: an SVG with no width renders at its intrinsic
size, and `viewBox="0 0 24 24"` with no CSS can mean a 300px clock face. The
`ico` class sets a default size, and because it's a single class it loses to any
more specific container rule — a deliberate use of CSS specificity.

### `aria-hidden="true"` on every icon

Icons are decorative. The meaning is always in the adjacent text or the
`aria-label` on the enclosing control. A screen reader announcing "image" before
every label would be pure noise.

---

## 15.8 `EngagementCard` — one card, two viewpoints

Used by both `MyBids` (tutor) and `Updates` (guardian):

```tsx
<EngagementCard
  key={e.bid_id}
  engagement={e}
  home="/tutor"
  counterpartLabel="Guardian"
  highlighted={highlight === `#post-${e.post_id}`}
/>
```

`home` prefixes its links; `counterpartLabel` names the other party. Everything
else is symmetric, because `ApiEngagement` is deliberately symmetric:

```ts
/** An accepted bid, from whichever side is asking. */
export interface ApiEngagement {
  bid_id: number
  post_id: number
  post_code: string
  post_title: string
  area: string
  address: string
  students: ApiStudent[]
  days: ApiWeekday[]
  duration_hours: number
  time_of_day: TimeOfDay
  amount: number
  budget: number
  decided_at: string | null
  other: ApiParty
  thread_id: number | null
  unread: number
}
```

`other` — not `tutor` or `guardian`. The API returns "the other person",
whoever you are. That one naming decision is what lets a single card serve both
roles.

> **A principle:** when two sides of a relationship need the same screen, model
> the data symmetrically and let a prop supply the labels. The alternative —
> two near-identical components — drifts apart within a month.

---

## 15.9 `HiredBanner` — browser storage, used correctly

```tsx
/**
 * Which hires this tutor has already acknowledged.
 *
 * Browser storage, deliberately: dismissing a banner is a per-viewer
 * convenience about one screen, not a fact about the arrangement. The
 * arrangement itself lives on Updates and is never dismissed — this only stops
 * the home page repeating news the tutor has read. Losing it (a new device,
 * cleared site data, a private window) costs one banner reappearing, which is
 * the right way for it to fail.
 */
const KEY = 'tuitionbd.dismissedHires'
```

That comment is the clearest statement of **when `localStorage` is appropriate**:

| Belongs in `localStorage` | Belongs on the server |
|---|---|
| Per-device, per-viewer | Per-account |
| Losing it is a minor annoyance | Losing it loses information |
| A UI convenience | A fact about the domain |

Dismissing a banner passes all three. Accepting a bid passes none.

```tsx
function readDismissed(): number[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}
```

Three layers of defence on data that could be anything:

1. `try/catch` — storage may throw, `JSON.parse` may throw.
2. `Array.isArray` — it might be an object.
3. `.filter((n): n is number => typeof n === 'number')` — it might be an array of
   garbage.

The type predicate again (chapter 12), narrowing `unknown[]` to `number[]`.

**Anything from storage is untrusted input**, because the user can edit it and a
previous version of your app may have written a different shape. This is how you
read it.

```tsx
const [dismissed, setDismissed] = useState<number[]>(readDismissed)
```

Lazy initial state by passing the function by name (chapter 5).

```tsx
const load = useCallback((signal: AbortSignal) => api<ApiUpdates>('/updates', { signal }), [])
// Same cache key as the Updates page, so arriving from there costs nothing.
const updates = useAsync(load, { key: 'updates' })

const showing = useMemo(
  () => (updates.data?.engagements ?? []).filter((e) => !dismissed.includes(e.bid_id)),
  [updates.data, dismissed],
)

function dismiss(bidId: number) {
  const next = [...dismissed, bidId]
  setDismissed(next)
  writeDismissed(next)
}

if (showing.length === 0) return null
```

State **and** storage updated together, from one new array. And `return null`
when there's nothing — a component that renders nothing most of the time is
perfectly normal.

---

## 15.10 Design decisions recorded in comments

Something unusual about this codebase, worth naming explicitly: nearly every
non-obvious decision has a comment saying **why**, often including what was
tried before.

```tsx
// TutorBidCard.tsx
// The star rating and review count sat beside every name even when
// both were empty, which is most tutors on a new marketplace — "★ — (0
// reviews)" is worse than nothing, so they appear only once there is a rating.
```

```tsx
// TuitionCard.tsx
// The reference code, the street address, the guardian's note and the gender
// preference were all on here too — four more things to read past on every
// card ... They are on the bid screen, which is one tap away.
```

```tsx
// Login.tsx
// This used to be guessed from whether the returned role matched the one
// the person picked — which is true for almost every returning user, so almost
// everyone was sent to set-up instead of to their home page.
```

```tsx
// AuthProvider.tsx
// Treating a network blip as a logout signed people out whenever their
// connection hiccuped, which on a slow link is often.
```

```tsx
// Icon.tsx
// a 300px clock face in the middle of a card, which is exactly what happened.
```

Every one of these records a bug that was found and fixed. The comment stops it
coming back, because the next person — including you in six months — can see
what the obvious-looking alternative costs.

> **Comment the *why*, not the *what*.** `// set loading to true` is noise.
> `// Treating a network blip as a logout signed people out` is institutional
> memory.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **Adapter / view model** | A layer converting API shapes into render-ready ones. |
| **Pure function** | Same input → same output, no side effects. |
| **Default parameter** | `fn(x, y = [])` — a fallback when omitted. |
| **`currentColor`** | SVG/CSS keyword: inherit the surrounding text colour. |
| **JSX spread** | `{...obj}` to pass many props at once. |
| **Intersection type** | `A & B` — satisfies both. |
| **Symmetric data model** | `other` instead of `tutor`/`guardian`, so one view serves both. |
| **CSS specificity** | A single class loses to a more specific selector — used on purpose. |

Next: [16 — Glossary](16-glossary.md)
