# 9 — Placing a bid: controlled forms

> Frontend: `src/tutor/pages/BidPreview/BidPreview.tsx`,
> `components/BidModal.tsx`
> Backend: `app/routers/tuitions.py` (bid creation)

The bid sheet is a small form, and it's the cleanest example of a **controlled
form** in the app. Chapter 10 covers the opposite approach — uncontrolled — so
read these two together to understand the choice.

---

## 9.1 The route renders the board *and* the sheet

```tsx
import { useCallback } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import BidModal from './components/BidModal'
import FindTuitions from '@/tutor/pages/FindTuitions/FindTuitions'
import { api } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { adaptTuition } from '@/shared/api/adapt'
import type { ApiTuition } from '@/shared/api/types'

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

Twenty-five lines, and the design decision inside them is worth dwelling on.

`/tutor/bid/42` is a **real route**, not a modal toggled by state. The page
renders the whole board underneath and lays the sheet over it. Which means:

- The URL is shareable and bookmarkable.
- Browser Back closes the sheet — because Back is just navigation.
- The board is still visible behind the scrim, so context isn't lost.
- Closing is a `<Link to="/tutor/tuitions">`, with no close handler anywhere.

```tsx
<Link className="bmodal__scrim" to="/tutor/tuitions" aria-label="Back to tuitions" />
```

> **The general idea:** if a thing has a URL, let the router own it. State-driven
> modals break Back, can't be linked to, and need their own open/close plumbing.

### Why the board isn't re-fetched

`<FindTuitions />` re-mounts here, and its `useAsync` has a cache key. So the
board you just came from is in the cache, renders instantly from it, and
revalidates behind the sheet. Chapter 7's caching is what makes this
"render the whole page again" approach cheap enough to be reasonable.

### `loading`, `error` and `data` all checked

```tsx
{!loading && !error && data && (
  <BidModal tuition={adaptTuition(data)} raw={data} />
)}
```

The sheet renders only when there is real data. Until then you see the board,
which is a perfectly acceptable loading state for an overlay.

### Two props from one object

```tsx
<BidModal tuition={adaptTuition(data)} raw={data} />
```

```tsx
interface Props {
  tuition: Tuition
  /** Raw record, for the numbers the form needs unformatted. */
  raw: ApiTuition
}
```

The adapted `Tuition` has `salary: "৳5,000"` — right for display, useless for
arithmetic. The form needs `raw.budget` as the number `5000` to compute presets
and the over/under-budget delta. Rather than parsing the formatted string back
into a number, both are passed. Chapter 15 covers this boundary.

---

## 9.2 Controlled inputs

```tsx
export default function BidModal({ tuition, raw }: Props) {
  const navigate = useNavigate()

  const [amount, setAmount] = useState(String(raw.my_bid?.amount ?? raw.budget))
  const [message, setMessage] = useState(raw.my_bid?.message ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
```

A **controlled input** has both `value` and `onChange` driven by React:

```tsx
<input
  className="bmodal__input"
  type="text"
  inputMode="numeric"
  value={amount}
  onChange={(e) => setAmount(e.target.value)}
/>
```

The data flow is a loop:

```
state.amount ──value──▶ <input> ──user types──▶ onChange ──setAmount──▶ state.amount
```

React is the **single source of truth**. The DOM input is just a view of state.

If you write `value={amount}` without `onChange`, the input becomes read-only
and React warns you. If you write neither, it's uncontrolled (chapter 10).

### Why controlled here

Because four other things on screen depend on what's typed, live:

```tsx
const value = Number(amount.replace(/,/g, ''))
const valid = Number.isFinite(value) && value >= 500 && value <= 100000
const delta = value - raw.budget
const presets = [raw.budget - 500, raw.budget, raw.budget + 500].filter((n) => n >= 500)
```

1. The validity hint updates as you type.
2. The submit button enables/disables.
3. The preset chip highlights when the amount matches it.
4. The over/under-budget delta recalculates.

All four are **derived values** (chapter 2) — recomputed on each render, never
stored. With an uncontrolled input, none of this would be possible without
reading the DOM manually.

### Seeding from an existing bid

```tsx
const [amount, setAmount] = useState(String(raw.my_bid?.amount ?? raw.budget))
const [message, setMessage] = useState(raw.my_bid?.message ?? '')
```

`ApiTuition.my_bid` is this tutor's existing bid on this post, or `null`. So:

- Already bid? Seed with your previous amount and message — this is an edit.
- First time? Seed with the guardian's budget, which is the most likely answer.

Same mechanism drives the button's label:

```tsx
{busy ? 'Sending…' : raw.my_bid ? 'Update bid' : 'Submit bid'}
```

A nested ternary used well: busy beats everything, then edit vs create.

> Note: `useState(initialValue)` uses the initial value **only on first mount**.
> If `raw` changed while mounted, the inputs would not update. That's fine here
> because `BidPreview` only renders `BidModal` once data has arrived, and the id
> can't change without a route change. If you ever need state to track a
> changing prop, the fix is a `key` (chapter 3) — which is exactly what
> `Messages` does with `<Conversation key={openId} />`.

### Storing a string, computing a number

```tsx
const [amount, setAmount] = useState(String(raw.my_bid?.amount ?? raw.budget))
const value = Number(amount.replace(/,/g, ''))
```

`amount` is a **string**, deliberately. Store it as a number and typing becomes
hostile: clearing the field gives `""` → `Number("")` → `0` → the field shows
`0` and you can't delete it.

Keeping the raw text and converting when you need a number is the standard
approach for numeric text inputs.

`.replace(/,/g, '')` strips thousands separators someone might paste. `/,/g` is
a regular expression — a comma, `g` for global (all of them, not just the
first).

```tsx
const valid = Number.isFinite(value) && value >= 500 && value <= 100000
```

`Number.isFinite` rejects `NaN` and `Infinity`. `Number("abc")` is `NaN`, so
typing letters makes `valid` false without any extra check.

> `Number.isFinite` (on the `Number` object) is stricter than the global
> `isFinite`, which coerces its argument first. Prefer the `Number.` one.

### `inputMode="numeric"`

```tsx
<input type="text" inputMode="numeric" ... />
```

Not `type="number"`. On a phone, `inputMode="numeric"` brings up the number pad
while keeping the field a plain text input — so no browser spinners, no locale
weirdness, no `e`/`+`/`-` being silently accepted, and `.replace(/,/g, '')`
still works on whatever gets pasted in.

### The presets

```tsx
const presets = [raw.budget - 500, raw.budget, raw.budget + 500].filter((n) => n >= 500)
```

```tsx
<div className="bmodal__presets">
  {presets.map((preset) => (
    <button
      key={preset}
      type="button"
      className={`chip${value === preset ? ' chip--on' : ''}`}
      onClick={() => setAmount(String(preset))}
    >
      {taka(preset)}
    </button>
  ))}
</div>
```

`.filter((n) => n >= 500)` drops a below-minimum preset for a very low budget.
`value === preset` highlights the matching chip — a derived class, computed from
the typed value, so typing `5000` by hand lights the same chip as clicking it.

`type="button"` again. Without it, these three buttons inside a `<form>` would
submit the bid.

### The live hint

```tsx
<p className={`bmodal__hint${!valid ? ' is-error' : ''}`}>
  {!valid
    ? 'Enter an amount between ৳500 and ৳100,000.'
    : delta === 0
      ? 'Matches their budget.'
      : delta < 0
        ? `${taka(-delta)} below budget.`
        : `${taka(delta)} above budget — say why below.`}
</p>
```

Four states in one chained ternary. The last line is a nice touch: bidding above
budget isn't forbidden, but it gets a nudge toward justifying it.

`taka(-delta)` negates a negative to print a positive number with the right
wording — `"৳500 below budget"` rather than `"৳-500"`.

### The character counter

```tsx
<label className="field">
  <span className="field__label">
    Message
    <span className="bmodal__counter">{message.length}/240</span>
  </span>
  <textarea
    className="textarea"
    rows={3}
    maxLength={240}
    placeholder="Your institution, relevant experience, and how far you live from the area."
    value={message}
    onChange={(e) => setMessage(e.target.value)}
  />
</label>
```

`maxLength` is enforced by the browser; `{message.length}/240` is only possible
because the value is in state. Another reason to be controlled.

A `<textarea>` in React takes `value`, not children — unlike HTML, where the
content goes between the tags.

---

## 9.3 Submitting

```tsx
async function submit(event: React.FormEvent) {
  event.preventDefault()
  if (!valid) return
  setError(null)
  setBusy(true)
  try {
    await api(`/tuitions/${raw.id}/bids`, {
      method: 'POST',
      body: { amount: value, message: message.trim() || null },
    })
    navigate('/tutor/bids', { replace: true })
  } catch (err) {
    setError(err instanceof ApiError ? err.message : 'Could not reach the server')
  } finally {
    setBusy(false)
  }
}
```

### `event.preventDefault()`

An HTML form's default submit behaviour is a full page navigation. In an SPA
that would reload the entire app. **Every single form handler in this codebase
starts with this line** — `BidModal`, `PostTuition`, `TeachingProfile`,
`Messages`, `Settings`. Forget it once and you'll immediately see why.

### `message.trim() || null`

Empty string becomes `null`. The API models "no message" as `null`, not `""`,
and sending the right one keeps the database clean. `ApiBid.message` is typed
`string | null` for the same reason.

### The busy/error/finally shape

Identical to `Login` in chapter 4, and it's the standard shape for every
mutation in the app:

```
setError(null)  →  setBusy(true)  →  try { await; navigate }
                                     catch { setError(message) }
                                     finally { setBusy(false) }
```

`finally` guarantees the button re-enables on both paths.

### Where it goes

```tsx
navigate('/tutor/bids', { replace: true })
```

To My Bids, not back to the board, because that's where the bid now lives.
`replace: true` so Back doesn't return to a form that would post a duplicate.

### The form element itself

```tsx
<form
  className="bmodal"
  onSubmit={submit}
  role="dialog"
  aria-labelledby="bmodal-title"
  aria-modal="true"
>
```

The `<form>` *is* the dialog. `role="dialog"` and `aria-modal="true"` tell
assistive technology this is a modal; `aria-labelledby` points at the heading
that names it:

```tsx
<h2 className="bmodal__title" id="bmodal-title">
  {classSummary(tuition.students)}
</h2>
```

Because it's a real form, Enter submits from any field, and the button works
without an `onClick`:

```tsx
<button className="btn btn--primary" type="submit" disabled={!valid || busy}>
  {busy ? 'Sending…' : raw.my_bid ? 'Update bid' : 'Submit bid'}
</button>
```

`disabled={!valid || busy}` — can't submit an invalid amount, can't double-submit.

---

## 9.4 Validate in both places, differently

The frontend check:

```tsx
const valid = Number.isFinite(value) && value >= 500 && value <= 100000
```

The backend check (Pydantic, in `app/schemas.py`) is the one that actually
matters. If they disagree, the API wins and `client.ts` turns its `detail` into
an `ApiError` that lands in `setError`.

The division of responsibility is the same as chapter 4's `.ac.bd` rule:

| Layer | Purpose |
|---|---|
| Frontend | Immediate feedback. Nobody waits for a round trip to be told 50 taka is too low. |
| Backend | Enforcement. It cannot be bypassed. |

Frontend validation is a **convenience**. Never the protection.

`PostTuition` articulates the related principle in its own comment:

```
Validation is per step instead, and only checks what the API itself enforces.
```

Client validation that's *stricter* than the server is its own bug: it blocks
submissions the API would have happily accepted, and users have no way to tell
the difference between a rule and a bug.

---

## 9.5 The detail panel

```tsx
<section className="bmodal__detail">
  <StudentList students={tuition.students} highlightMatches />

  <ul className="bmodal__facts">
    <li>
      <Clock />
      {tuition.days.join(', ')} · {tuition.duration} ·{' '}
      <span className="bmodal__time">{tuition.timeOfDay}</span>
    </li>
    <li>
      <MapPin />
      {tuition.address}
    </li>
    <li>
      <User />
      {GENDER_LABEL[tuition.genderPref]} · {tuition.bidCountLabel}
    </li>
  </ul>

  {tuition.note && (
    <blockquote className="bmodal__note">
      <span className="t-label">From the guardian</span>
      {tuition.note}
    </blockquote>
  )}
</section>
```

### `highlightMatches` — a boolean prop shorthand

```tsx
<StudentList students={tuition.students} highlightMatches />
```

In JSX, a prop with no value is `true`. `highlightMatches` ≡
`highlightMatches={true}`. Idiomatic for boolean flags.

The same shorthand appears on icons: `<Star filled />`, `<Bookmark filled={tuition.saved} />`.

### `GENDER_LABEL`

```tsx
const GENDER_LABEL: Record<Tuition['genderPref'], string> = {
  any: 'Any tutor',
  male: 'Male tutor',
  female: 'Female tutor',
}
```

Another `Record` lookup. The API stores `any`; the user reads "Any tutor".

### The privacy line

```tsx
<footer className="bmodal__foot">
  <p className="bmodal__privacy">
    <Lock />
    Your number stays hidden until they accept.
  </p>
```

This isn't decoration — it reflects a real backend rule. `ApiTuition` documents
the other side of it:

```ts
/**
 * Present only once the viewer has earned it — see the API's privacy rule.
 * Null when they have earned it but the guardian has not added a number,
 * which is the case for every account created through Google until its
 * owner fills one in.
 */
guardian_phone?: string | null
```

and `ApiParty`:

```ts
/** Present only once a bid between the two has been accepted. */
phone: string | null
```

The field is *absent from the response* until it's earned. The frontend can't
leak what it was never sent. That's the correct way to do field-level privacy —
not sending it and hiding it in the UI.

---

## 9.6 Controlled vs uncontrolled: the decision

| | Controlled | Uncontrolled |
|---|---|---|
| Value lives in | React state | The DOM |
| Props | `value` + `onChange` | `defaultValue` / `defaultChecked` |
| Read on submit | From state | `new FormData(form)` |
| Re-renders per keystroke | Yes | No |
| Live validation / counters / dependent UI | Easy | Needs manual DOM reads |

**Use controlled when something else on screen depends on the value as it
changes.** `BidModal` has four such things.

**Use uncontrolled when you only need the value at submit time.**
`PostTuition` has ~20 fields and needs none of them live — chapter 10.

Both are in your codebase, and both are the right choice where they're used.
That's not inconsistency; it's picking the tool that fits.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **Controlled input** | `value` + `onChange` from React state. |
| **`event.preventDefault()`** | Stop the browser's default — here, a page reload. |
| **`React.FormEvent`** | The type of a form submit event. |
| **`inputMode="numeric"`** | Numeric keypad on mobile, still a text input. |
| **`Number.isFinite`** | Strict numeric check; rejects `NaN`. |
| **Boolean prop shorthand** | `<X flag />` means `flag={true}`. |
| **`role="dialog"` / `aria-modal`** | Tells assistive tech this is a modal. |
| **`aria-labelledby`** | Points at the element that names this one. |
| **Route-as-modal** | A URL for the overlay; Back closes it. |

Next: [10 — Post a tuition](10-post-a-tuition.md)
