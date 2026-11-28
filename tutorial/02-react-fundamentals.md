# 2 — React fundamentals, using your own components

> Files in this chapter: `EmptyState.tsx`, `Tabs.tsx`, `DayPicker.tsx`,
> `TuitionCard.tsx`, `SubjectPicker.tsx`, `types.ts`

Chapter 1 ended with "a component is a function that returns JSX". This chapter
turns that into everything you need: **props**, **state**, **re-rendering**,
**hooks**, and the TypeScript you'll meet on every line.

---

## 2.1 Props — passing data *down*

Props are the arguments to a component function. They flow **one way only**:
parent → child. A child can never reach up and change its parent's data. (It can
*ask* the parent to, by calling a function the parent passed down — more on that
in 2.5.)

Your `DayPicker` is the smallest honest example. `src/shared/components/DayPicker/DayPicker.tsx`:

```tsx
import { WEEK_DAYS } from '@/shared/data/guardian'
import './DayPicker.css'

interface Props {
  /** Day ids that start out selected, e.g. ['sat', 'mon', 'wed']. */
  defaultDays?: string[]
  /** Field name the checked days are submitted under — FormData.getAll(name). */
  name?: string
}

/** Saturday-first, as the week runs in Bangladesh. */
export default function DayPicker({ defaultDays = [], name = 'days' }: Props) {
  return (
    <div className="dpicker">
      {WEEK_DAYS.map((day) => (
        <label key={day.id} className="dpicker__day">
          <input
            type="checkbox"
            name={name}
            value={day.id}
            className="dpicker__input"
            defaultChecked={defaultDays.includes(day.id)}
          />
          {day.label}
        </label>
      ))}
    </div>
  )
}
```

Used in `PostTuition.tsx` like this:

```tsx
<DayPicker defaultDays={['sat', 'mon', 'wed']} />
```

### Destructuring in the parameter list

```tsx
function DayPicker({ defaultDays = [], name = 'days' }: Props)
```

This is plain modern JavaScript, not React. It is shorthand for:

```tsx
function DayPicker(props: Props) {
  const defaultDays = props.defaultDays ?? []
  const name = props.name ?? 'days'
```

The `= []` and `= 'days'` are **default values**, used when the parent doesn't
pass that prop. That is why `<DayPicker defaultDays={['sat']} />` works even
though `name` was never given.

### The `?` in `defaultDays?: string[]`

TypeScript. `?` means **optional** — the parent may omit it. Without the `?`,
leaving it out would be a type error.

### `interface Props`

A TypeScript description of the shape of an object. It generates **no
JavaScript** — it is erased at build time. Its entire job is to let your editor
and `tsc` catch mistakes:

```tsx
<DayPicker defaultDays="sat" />   // ✗ error: string is not string[]
<DayPicker dayz={['sat']} />      // ✗ error: no such prop
```

Every component in this app declares one. Some are tiny, some are large; the
pattern never changes.

---

## 2.2 `.map()` — turning an array into a list of elements

```tsx
{WEEK_DAYS.map((day) => (
  <label key={day.id} className="dpicker__day">
    ...
  </label>
))}
```

`.map()` is the ordinary JavaScript array method: it takes a function, runs it
on each item, and returns a new array of the results. Here each result is a JSX
element, and React knows how to render an array of elements.

**The braces `{ }` mean "evaluate this JavaScript and put the result here."**
This is how *any* dynamic value gets into JSX:

```tsx
<h3>{tuition.area}</h3>                    {/* a variable */}
<p>{tuition.days.join(', ')}</p>           {/* a method call */}
<span>{count > 9 ? '9+' : count}</span>    {/* a conditional */}
```

### `key` — the prop React needs but never passes on

```tsx
<label key={day.id} ...>
```

When React re-renders a list, it has to work out which items are the same ones
as last time, which are new, and which are gone. `key` is the identity tag it
uses. **Rules:**

- Unique among siblings (not globally).
- **Stable** — the same item must keep the same key between renders.
- Never the array index, if the list can reorder or have items removed.

Your codebase gets this right everywhere. Look at these three:

```tsx
// FindTuitions.tsx — the database id
{tuitions.map((tuition) => (
  <TuitionCard key={tuition.id} tuition={tuition} onSavedChange={applySaved} />
))}

// PostTuition.tsx — an id that survives removing a sibling
{studentIds.map((id, index) => (
  <StudentBlock key={id} groupId={id} index={index + 1} ... />
))}

// FindTuitions.tsx — index is fine, because this list never changes
{[0, 1, 2].map((i) => (
  <div key={i} className="find__skeleton" aria-hidden="true" />
))}
```

The `StudentBlock` one is the instructive case. `studentIds` is `[1, 2, 3]`.
Remove student 2 and it becomes `[1, 3]`. If the key were the index, student 3
would suddenly have key `1` — React would think it *is* student 1, and keep
student 1's typed-in subjects in it. Keying on the id avoids that completely.

---

## 2.3 State — data a component remembers

Props come from outside. **State** is a component's own memory, and changing it
is what causes the screen to update.

`src/shared/components/SubjectPicker/SubjectPicker.tsx` (trimmed to the state):

```tsx
export default function SubjectPicker({ initial, name = 'subjects' }: Props) {
  const [subjects, setSubjects] = useState<string[]>(initial)
  const [draft, setDraft] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
```

### Reading `useState`

```tsx
const [draft, setDraft] = useState('')
//     ↑       ↑                   ↑
//   value   setter        initial value
```

`useState` returns an **array of exactly two things**, and `const [a, b] = ...`
is array destructuring — it names the first element `draft` and the second
`setDraft`. The names are yours to choose; `value` / `setValue` is the universal
convention.

- `draft` — the current value. Read-only. Never assign to it.
- `setDraft(next)` — tells React "the value is now `next`; re-render me".

### The golden rule

```tsx
draft = 'Physics'        // ✗ does nothing. React never finds out.
setDraft('Physics')      // ✓ updates the value AND re-renders
```

### Updating from the previous value

Two forms. From `SubjectPicker.add()`:

```tsx
function add(raw: string) {
  const value = raw.trim().replace(/,+$/, '').trim()
  if (!value) return
  setSubjects((current) =>
    current.some((s) => s.toLowerCase() === value.toLowerCase()) ? current : [...current, value],
  )
  setDraft('')
  setActive(0)
}
```

`setSubjects(current => ...)` passes a **function**. React calls it with the
latest value and uses the return value as the new state. Use this form whenever
the new value depends on the old one — it is always correct, even if several
updates are queued in the same tick.

Compare `setDraft('')`, which just sets a flat value because it doesn't care
what was there.

### State is immutable — you replace, you don't edit

```tsx
[...current, value]          // ✓ a NEW array, with value appended
current.push(value)          // ✗ mutates the old array; React sees no change
```

React decides whether to re-render by comparing the old value to the new one
with `Object.is` — essentially `===`. `push` returns the *same array object*, so
`===` says "unchanged" and nothing repaints.

The same reasoning drives `{ ...t, saved }` in `FindTuitions.tsx`:

```tsx
mutateBoard((current) =>
  (current ?? []).map((t) => (String(t.id) === id ? { ...t, saved } : t)),
)
```

`{ ...t, saved }` makes a **copy** of the object `t` with the `saved` field
replaced. Everything else is carried over by the `...` spread. The untouched
items are returned as-is (`: t`), which is deliberate — React can skip
re-rendering those cards entirely.

### `remove` — filtering instead of splicing

```tsx
function remove(subject: string) {
  setSubjects((current) => current.filter((s) => s !== subject))
  inputRef.current?.focus()
}
```

`.filter()` returns a new array. `.splice()` would mutate. Same reason.

---

## 2.4 What "re-render" actually means

This trips up everyone coming from jQuery or plain DOM work.

When state changes, React **calls your component function again, from the top**.
Every `const` inside it is recalculated. It then compares the new JSX to the old
JSX and changes only the DOM nodes that actually differ.

So in `SubjectPicker`, these lines run on **every single keystroke**:

```tsx
const query = draft.trim()
const taken = subjects.map((s) => s.toLowerCase())
const matches = SUBJECT_OPTIONS.filter(
  (option) =>
    option.toLowerCase().includes(query.toLowerCase()) && !taken.includes(option.toLowerCase()),
).slice(0, MAX_SUGGESTIONS)

const isNew =
  query.length > 0 && !SUBJECT_OPTIONS.some((o) => o.toLowerCase() === query.toLowerCase())
```

That is fine and intended. These are **derived values** — computed from state,
not stored as state. Storing `matches` in its own `useState` would mean keeping
it in sync by hand, and it would inevitably drift out of date.

> **A rule worth internalising:** if a value can be calculated from existing
> state or props, calculate it. Don't store it.

Your code follows this consistently. `FindTuitions.tsx`:

```tsx
const activeCount =
  filters.areas.length +
  filters.curricula.length +
  (filters.timeOfDay ? 1 : 0) +
  (filters.minBudget > 0 ? 1 : 0) +
  (filters.q.trim() ? 1 : 0)
```

`activeCount` is never state. It is recomputed from `filters` each render, so it
cannot possibly be wrong.

Only when a derivation is genuinely expensive — or when its *identity* matters
for other hooks — does the app wrap it in `useMemo`. Chapter 7 covers that.

---

## 2.5 Lifting state up, and callback props

A child cannot change its parent's state directly. The parent passes down a
**function**, and the child calls it. That function is just another prop.

`src/shared/components/ui/Tabs.tsx` — the whole file:

```tsx
import './Tabs.css'

export interface TabDef<T extends string> {
  id: T
  label: string
  /** Shown beside the label; omitted entirely when undefined, not when zero. */
  count?: number
  /** Tints the active underline and count — for states that carry meaning. */
  tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'info'
}

interface Props<T extends string> {
  tabs: TabDef<T>[]
  active: T
  onChange: (id: T) => void
  label: string
}

/**
 * One tab row for the whole app.
 *
 * Underline rather than a pill group: the counts vary in width, and pills made
 * the row jump about as they changed.
 */
export default function Tabs<T extends string>({ tabs, active, onChange, label }: Props<T>) {
  return (
    <nav className="tabs" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`tabs__tab tabs__tab--${tab.tone ?? 'neutral'}${
            active === tab.id ? ' is-active' : ''
          }`}
          onClick={() => onChange(tab.id)}
          aria-current={active === tab.id ? 'page' : undefined}
        >
          {tab.label}
          {tab.count !== undefined && <span className="tabs__count">{tab.count}</span>}
        </button>
      ))}
    </nav>
  )
}
```

Notice: **`Tabs` has no state at all.** It is given `active` and told what to
call when a tab is clicked. The parent (`MyBids.tsx`) owns the truth:

```tsx
<Tabs tabs={tabs} active={tab} onChange={selectTab} label="Bid status" />
```

This is called a **controlled component** — the parent controls it. It is the
dominant pattern in this codebase, and the reason is practical: in `MyBids` the
active tab also lives in the URL query string, which `Tabs` has no business
knowing about.

### Naming: `onSomething` / `handleSomething`

The prop that *receives* a function is named `onX`. The function that *is*
passed is often named `handleX` or just described by what it does. From
`TuitionCard.tsx`:

```tsx
interface Props {
  tuition: Tuition
  /**
   * Reports the new saved state so the board can update just this card.
   * The id is the adapted, string-typed one this component renders with.
   */
  onSavedChange?: (id: string, saved: boolean) => void
}
```

and from `FindTuitions.tsx`:

```tsx
<TuitionCard key={tuition.id} tuition={tuition} onSavedChange={applySaved} />
```

Read the type `(id: string, saved: boolean) => void` as: "a function taking a
string and a boolean, returning nothing". `void` means no useful return value.

### Why `onClick={() => onChange(tab.id)}` and not `onClick={onChange(tab.id)}`

```tsx
onClick={() => onChange(tab.id)}   // ✓ a function; React calls it on click
onClick={onChange(tab.id)}         // ✗ calls it NOW, during render
```

The second form runs `onChange` while rendering and hands React whatever it
returned (`undefined`). If `onChange` sets state, you get an infinite render
loop. The arrow function `() => ...` wraps it so it only runs when clicked.

When no arguments are needed you can pass the function directly:

```tsx
// TuitionCard.tsx
onClick={toggleSaved}
```

---

## 2.6 Conditional rendering — four patterns, all in your code

React has no `v-if` or `*ngIf`. You use ordinary JavaScript expressions.

**1. `&&` — render it, or render nothing.**

```tsx
// TuitionCard.tsx
{tuition.isMatch && (
  <span className="tcard__match">
    <Star filled />
    Matches you
  </span>
)}
```

`false && anything` is `false`, and React renders nothing for `false`,
`null`, `undefined` or `true`.

> **The number trap.** `{count && <Badge/>}` renders a literal **`0`** on screen
> when `count` is 0, because `0` is falsy but React *does* render the number 0.
> Your code sidesteps this correctly everywhere by comparing explicitly:
>
> ```tsx
> {unread > 0 && <span className="tbar__badge">{unread}</span>}
> {count > 0 && <span className="bnav__badge">{count > 9 ? '9+' : count}</span>}
> {tuition.students.length > 1 && <span>{tuition.students.length} students</span>}
> ```

**2. Ternary — one or the other.**

```tsx
// TuitionCard.tsx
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

**3. Chained ternaries — a mini switch.** `FindTuitions.tsx` picks between five
states with one expression:

```tsx
{board.error ? (
  <EmptyState title="Could not load tuitions" body={board.error} ... />
) : board.loading ? (
  <div className="find__list">{[0,1,2].map(i => <div key={i} className="find__skeleton" />)}</div>
) : tuitions.length > 0 ? (
  <div className="find__list">{tuitions.map(...)}</div>
) : activeCount > 0 ? (
  <EmptyState title="No tuitions match these filters" ... />
) : (
  <EmptyState title="No tuitions posted yet" ... />
)}
```

Read it top to bottom as a priority list: error beats loading, loading beats
results, and an empty board says something different depending on whether the
user filtered it.

**4. Early `return` — bail out before any JSX.**

```tsx
// TutorLayout.tsx
if (loading) return <div className="route-fallback" aria-hidden="true" />
if (!user) return <Navigate to="/login" replace />
if (user.role !== 'tutor') return <Navigate to="/guardian/tuitions" replace />
```

and

```tsx
// HiredBanner.tsx
if (showing.length === 0) return null
```

`return null` means "render nothing at all". Perfectly normal.

> **Important constraint:** early returns must come **after** all your hooks. See
> 2.8.

---

## 2.7 Dynamic `className` — template literals

CSS classes are just strings, built with backticks:

```tsx
// TuitionCard.tsx
<article className={`tcard${tuition.isMatch ? ' is-match' : ''}`}>
```

Backticks are a **template literal**; `${...}` interpolates a value. So this
produces `"tcard"` or `"tcard is-match"`. Note the leading space inside the
string — without it you'd get `tcardis-match`.

More examples from your code:

```tsx
// Tabs.tsx — a modifier from data, plus a state class
className={`tabs__tab tabs__tab--${tab.tone ?? 'neutral'}${active === tab.id ? ' is-active' : ''}`}

// TuitionCard.tsx — a status becomes part of the class name
className={`tcard__placed tcard__placed--${tuition.bid.status}`}

// Messages.tsx — nested template literal
className={`msgs__thread${thread.id === openId ? ' is-active' : ''}${
  thread.unread > 0 ? ' is-unread' : ''
}`}
```

The naming is **BEM**: `block__element--modifier`. `tcard` is the block,
`tcard__title` an element inside it, `tcard__placed--accepted` a variant. `is-`
prefixes mark transient states. Consistent throughout the app.

`??` is the **nullish coalescing operator**: `a ?? b` gives `b` only when `a` is
`null` or `undefined`. Unlike `||`, it does *not* trigger on `0` or `''`, which
is why `tab.tone ?? 'neutral'` is correct and `tab.count ?? 0` would be wrong
for a count that is legitimately zero.

---

## 2.8 Hooks — the rules

Any function starting with `use` is a **hook**. You've met `useState` and
`useRef`; chapters ahead add `useEffect`, `useCallback`, `useMemo`,
`useContext`, plus router hooks and your own `useAsync`, `useAuth`,
`useNotifications`.

**Two rules, no exceptions:**

1. **Call hooks only at the top level of a component or another hook.** Never
   inside an `if`, a loop, a nested function, or after an early `return`.
2. **Call hooks only from components or other hooks.** Not from a plain function.

The reason is mechanical: React tracks hooks **by call order**. First
`useState` is slot 0, second is slot 1, and so on. Skip one with an `if` and
every later slot shifts, so your state values swap places.

This is why `TutorLayout` is written in exactly this order:

```tsx
export default function TutorLayout() {
  const { user, loading } = useAuth()      // ← hook first

  if (loading) return <div className="route-fallback" aria-hidden="true" />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'tutor') return <Navigate to="/guardian/tuitions" replace />

  return ( ... )                           // ← early returns after
}
```

And why `BidPreview.tsx` reads a little oddly at first:

```tsx
export default function BidPreview() {
  const { id } = useParams()

  const load = useCallback(() => api<ApiTuition>(`/tuitions/${id}`), [id])
  const { data, loading, error } = useAsync(load, Boolean(id))

  if (!id) return <Navigate to="/tutor/tuitions" replace />
  ...
```

The `if (!id)` guard comes *after* the fetch is set up, not before. It has to —
moving it up would put a `return` in front of two hooks. Instead the hook is
disabled with its second argument, `Boolean(id)`, so no request is made when
`id` is missing. Chapter 7 explains that `enabled` flag.

---

## 2.9 The TypeScript you'll actually meet

You do not need to learn all of TypeScript. This app uses about eight things.

**Basic annotations**

```ts
const name: string = 'Rahman'
function taka(amount: number): string { ... }
```

**Union types** — "one of these exact values". From `src/shared/types.ts`:

```ts
export type CurriculumId = 'bangla' | 'english' | 'british' | 'madrasha'
export type TimeOfDay = 'morning' | 'afternoon' | 'evening'
export type GenderPref = 'any' | 'male' | 'female'
export type Role = 'guardian' | 'tutor'
export type BidStatus = 'pending' | 'shortlisted' | 'accepted' | 'declined'
```

These are enormously useful. `role === 'tutro'` is a compile error, not a
mystery bug at 2am.

**Interfaces** — object shapes:

```ts
export interface Bid {
  amount: string
  status: BidStatus
  message: string
  placedLabel: string
}
```

**`|  null` and `?`** — two different kinds of "might not be there":

```ts
export interface ApiMe {
  id: number
  phone: string | null      // always present, but may be null
  full_name: string
  email: string | null
  role: ApiRole
  created_at: string
}

export interface ApiTuition {
  // ...
  guardian_phone?: string | null   // may be absent entirely, or present-but-null
}
```

**`Record<K, V>`** — an object used as a lookup table. This pattern is all over
your app:

```ts
// TuitionCard.tsx
const BID_STATUS_LABEL: Record<Bid['status'], string> = {
  pending: 'Bid placed',
  shortlisted: 'Shortlisted',
  accepted: 'Accepted',
  declined: 'Declined',
}

// Login.tsx
const HOME: Record<ApiRole, string> = {
  tutor: '/tutor/tuitions',
  guardian: '/guardian/tuitions',
}
```

`Record<ApiRole, string>` means "an object whose keys are exactly the `ApiRole`
values and whose values are strings". Miss a key and it won't compile. Then
`HOME[token.role]` is a guaranteed-safe lookup — much better than an `if/else`
chain you can forget to extend.

`Bid['status']` is an **indexed access type**: "whatever type the `status` field
of `Bid` has", i.e. `BidStatus`. It keeps the lookup table tied to the source of
truth.

**Generics** — a type with a blank to fill in:

```ts
// hooks.ts
export function useAsync<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  options: boolean | AsyncOptions = true,
): Async<T>
```

`<T>` is a placeholder. When you call `useAsync<ApiTuition[]>(...)`, `T` becomes
`ApiTuition[]`, so `data` is typed `ApiTuition[] | null` automatically. One hook,
correctly typed for every endpoint.

`Tabs<T extends string>` is the same idea with a constraint: `T` can be any type
as long as it's a string type. In `MyBids` it becomes
`'pending' | 'rejected' | 'accepted'`, so `onChange` is guaranteed to hand back
one of those three and nothing else.

**`as`** — a type assertion, "treat this as":

```tsx
// PostTuition.tsx
const curriculum = (form.get(`${group}-curriculum`) as CurriculumId | null) ?? 'bangla'
```

`FormData.get()` is typed as returning `FormDataEntryValue | null` because the
browser can't know what you put in there. You do know, so you assert it. Use
sparingly — `as` switches the type checker off for that expression.

**Type guards** — functions that narrow a type. From `MyBids.tsx`:

```ts
function isTab(value: string | null): value is Tab {
  return value === 'pending' || value === 'rejected' || value === 'accepted'
}
```

The return type `value is Tab` is the clever part. After `if (isTab(x))`,
TypeScript knows `x` is a `Tab` inside that branch. Used here:

```tsx
const fromUrl = params.get('tab')          // string | null
const tab: Tab = isTab(fromUrl) ? fromUrl : chosen
```

Without the guard, `fromUrl` is `string | null` and can't be assigned to `Tab`.

Also in `MyBids`:

```tsx
.filter((r): r is Row => Boolean(r.bid))
```

Same trick on `.filter()` — it tells TypeScript the surviving items definitely
have a `bid`, so later code doesn't need `?.` on it.

**`import type`** — a hint that an import is types-only:

```ts
import type { ApiTuition, ApiTutorProfile } from '@/shared/api/types'
```

Since types vanish at build time, this import produces no JavaScript at all. It
is good hygiene and avoids some circular-import problems.

---

## 2.10 Props vs state — the decision

| Question | Answer |
|---|---|
| Does the data come from the parent? | **Prop** |
| Does this component own it and change it? | **State** |
| Can it be calculated from props/state? | **Neither** — derive it on each render |
| Does it need to survive but *not* trigger a re-render? | **Ref** (chapter 10) |
| Do many unrelated components need it? | **Context** (chapter 5) |

Examples straight from your app:

- `TuitionCard` gets `tuition` as a **prop**. It owns nothing.
- `SubjectPicker` owns `draft`, `subjects`, `open`, `active` as **state**.
- `FindTuitions` derives `activeCount` and `tuitions` — **neither**.
- `PostTuition` holds `formRef` as a **ref** — pointing at the DOM form, not
  something that should repaint anything.
- `AuthProvider` holds `user` in **Context** — the top bar, both layouts and the
  messages page all need it.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **Props** | Read-only inputs to a component, passed from the parent. |
| **State** | A component's own memory; changing it re-renders. |
| **`useState`** | Hook returning `[value, setValue]`. |
| **Re-render** | React calls your function again and diffs the result against the DOM. |
| **Derived value** | Computed from state/props during render instead of stored. |
| **Immutability** | Replace objects/arrays instead of mutating; React compares by reference. |
| **Spread (`...`)** | `{...obj, field: x}` / `[...arr, x]` — copy with changes. |
| **`key`** | Stable per-item identity in a list. |
| **Lifting state up** | Parent owns the state; children get a callback prop. |
| **Controlled component** | A component whose value is driven by its parent's state. |
| **Callback prop** | A function passed down so a child can report upward. |
| **Template literal** | Backtick string with `${}` interpolation. |
| **BEM** | `block__element--modifier` CSS naming. |
| **`??`** | Nullish coalescing — falls back only on `null`/`undefined`. |
| **`?.`** | Optional chaining — stops instead of throwing on `null`/`undefined`. |
| **Hook** | A `use*` function. Top level only, components/hooks only. |
| **Union type** | `'a' \| 'b' \| 'c'` — one of a fixed set. |
| **`Record<K,V>`** | Typed lookup object. |
| **Generic `<T>`** | A type placeholder filled in at the call site. |
| **Type guard** | `(x): x is T` — narrows a type inside a branch. |

Next: [3 — Routing](03-routing.md)
