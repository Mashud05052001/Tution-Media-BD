# 10 — Post a tuition: uncontrolled forms, `FormData`, and a wizard

> Files: `src/guardian/pages/PostTuition/PostTuition.tsx`,
> `components/StudentBlock.tsx`,
> `src/shared/components/SubjectPicker/SubjectPicker.tsx`,
> `src/shared/components/DayPicker/DayPicker.tsx`,
> `src/shared/components/ui/Stepper.tsx`

The guardian's biggest form: four steps, a variable number of students, each
with their own class, curriculum, gender and subjects. Roughly twenty fields.

And **almost none of them are in React state.** This chapter explains why that's
the right call, and how `FormData` makes it work.

---

## 10.1 The design, stated up front

```tsx
/**
 * Four steps rather than one long page.
 *
 * Every step stays mounted and is only hidden, so FormData still sees the whole
 * form on submit and moving back and forth never drops an answer. That is also
 * why nothing carries `required`: a hidden required field makes the browser
 * refuse to submit with an error it cannot show you. Validation is per step
 * instead, and only checks what the API itself enforces.
 */
```

Three decisions in one comment, each with its consequence:

1. **Hidden, not unmounted.** All four steps are in the DOM at all times; only
   `hidden` changes. So `FormData` sees everything, and going back and forth
   never loses an answer.
2. **No `required` attributes.** A hidden `required` field makes the browser
   block submission with a validation bubble it cannot display (you can't point
   at an invisible element). Classic trap.
3. **Per-step validation**, checking only what the API checks.

---

## 10.2 Uncontrolled inputs

```tsx
<input
  className="gpost__combo"
  name="area"
  list="area-options"
  defaultValue={saved?.area ?? ''}
  placeholder="Start typing your area"
/>
```

No `value`, no `onChange`. `defaultValue` sets the **initial** content and then
the browser owns it. React never re-renders when you type.

Compare with `BidModal`:

```tsx
value={amount}                                  // controlled
onChange={(e) => setAmount(e.target.value)}
```

```tsx
defaultValue={saved?.area ?? ''}                // uncontrolled
```

### Why uncontrolled here

**Nothing on screen depends on these values until submit.** Making them
controlled would mean:

- ~20 `useState` declarations, or one object with a 20-key update helper.
- A re-render of the entire four-step form on every keystroke.
- Twenty `value`/`onChange` pairs to write and keep correct.

For zero benefit, because no counter, no live hint, no dependent field needs the
value as it's typed.

The radios use the equivalent:

```tsx
{DURATION_OPTIONS.map((duration, index) => (
  <label key={duration} className="gpost__chip">
    <input
      type="radio"
      name="duration"
      value={duration.replace('h', '')}
      className="gpost__input"
      defaultChecked={index === 1}
    />
    {duration}
  </label>
))}
```

`defaultChecked` for checkboxes and radios; `defaultValue` for text. Using
`checked` or `value` instead would make them controlled and, without an
`onChange`, frozen.

### The `name` attribute becomes load-bearing

In a controlled form, `name` is often decorative. Here it's **how the field is
identified**:

```tsx
name="area"
name="address"
name="budget"
name="contact_phone"
name="gender"
name="note"
```

Spelled exactly as the API's JSON keys where it helps, which makes the submit
handler read almost like a mapping.

---

## 10.3 `FormData` — reading the whole form at once

```tsx
const form = new FormData(event.currentTarget)
```

`FormData` is a **browser API**, not React. Give it a `<form>` element and it
collects every named field inside it.

Three methods used in this file:

```tsx
form.get('area')          // the first value for this name, or null
form.getAll('days')       // ALL values for this name — an array
form.get('note') ?? ''    // with a fallback
```

`getAll` is what makes checkbox groups work. `DayPicker` renders seven
checkboxes **all named `days`**:

```tsx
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

Tick Saturday, Monday and Wednesday, and `form.getAll('days')` is
`['sat', 'mon', 'wed']`. Which is already exactly the shape the API wants:

```tsx
days: form.getAll('days').map(String) as ApiWeekday[],
```

`.map(String)` because `FormData` values are typed `FormDataEntryValue`
(`string | File`). The `as ApiWeekday[]` asserts the strings are valid weekday
ids — true because `DayPicker` only ever emits those.

---

## 10.4 `useRef` on the form element

```tsx
const formRef = useRef<HTMLFormElement>(null)
```

```tsx
<form className="gpost__card" onSubmit={submit} ref={formRef} onKeyDown={...}>
```

Needed because validation happens on the **Next** button, not on submit — so
there's no submit event carrying the form. The ref gives direct access:

```tsx
/** What must be true before leaving `index`. Returns the complaint, or null. */
function problemWith(index: number): string | null {
  const form = formRef.current
  if (!form) return null
  const data = new FormData(form)
  ...
```

`useRef` here is "a handle on a DOM node" (chapter 4, use 1). Same as `host` in
`GoogleButton`.

> Note that `submit` uses `event.currentTarget` instead, since the event gives
> it the form directly. Both are the same element.

---

## 10.5 Per-step validation

```tsx
function problemWith(index: number): string | null {
  const form = formRef.current
  if (!form) return null
  const data = new FormData(form)

  if (index === 0) {
    const students = readStudents(data)
    const bad = students.findIndex((s) => !s.class_label || s.subjects.length === 0)
    if (bad !== -1) {
      return `Student ${bad + 1} still needs a class and at least one subject.`
    }
  }
  if (index === 1) {
    if (!String(data.get('area') ?? '').trim()) return 'Enter the area this tuition is in.'
    if (String(data.get('address') ?? '').trim().length < 3) {
      return 'Enter the full address, so tutors can judge the commute.'
    }
  }
  if (index === 2 && data.getAll('days').length === 0) {
    return 'Pick at least one day of the week.'
  }
  if (index === 3) {
    const budget = Number(String(data.get('budget') ?? '').replace(/[^0-9]/g, ''))
    if (!Number.isFinite(budget) || budget < 500) {
      return 'Enter a monthly budget of at least 500 taka.'
    }
    const phone = phoneDigits(String(data.get('contact_phone') ?? ''))
    if (phone.length !== 11 || !phone.startsWith('01')) {
      return 'Enter a mobile number the tutor can call, like 01712345678.'
    }
  }
  return null
}
```

**Returns the problem, or `null`.** A function that returns the error message
rather than a boolean lets the caller both decide *and* display, in one call.

`.findIndex()` returns the position of the first match, or `-1`. Used here to
name *which* student is incomplete — `Student 2 still needs...` is far more
useful than "please complete all students".

`String(data.get('x') ?? '')` is the defensive dance around `FormData`'s typing:
`.get()` returns `FormDataEntryValue | null`, so `?? ''` handles null and
`String()` handles the `File` case that can't occur here.

`.replace(/[^0-9]/g, '')` strips everything that isn't a digit, so `"5,000"`
and `"৳5000"` both become `"5000"`.

---

## 10.6 Step navigation that can't be cheated

```tsx
function goTo(next: number) {
  // Moving forward has to clear every step in between, so jumping via the
  // progress bar cannot skip a requirement.
  if (next > step) {
    for (let i = step; i < next; i += 1) {
      const problem = problemWith(i)
      if (problem) {
        setStep(i)
        setError(problem)
        return
      }
    }
  }
  setError(null)
  setStep(next)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
```

The `Stepper` is clickable, so a guardian on step 1 could click straight to step
4. The loop validates **every step in between**, and on the first failure jumps
back to *that* step with *its* message.

Going backwards is unchecked — you should always be able to return and fix
something.

`window.scrollTo({ top: 0, behavior: 'smooth' })` — a new step starts at its own
beginning rather than wherever the previous one was scrolled to. Direct DOM
manipulation, and correct: scroll position is not React's concern.

---

## 10.7 Re-validating everything at submit

```tsx
async function submit(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault()

  // Re-check everything, not just the last step: a guardian can reach the
  // end and then go back and empty a field.
  for (let i = 0; i < STEPS.length; i += 1) {
    const problem = problemWith(i)
    if (problem) {
      setStep(i)
      setError(problem)
      return
    }
  }
  ...
```

The comment names the exact hole this closes. Reach step 4, go back to step 1,
delete the class, return to step 4, submit. Per-step checks already passed once;
without this loop, an invalid post would go out.

Then the body is assembled:

```tsx
  const form = new FormData(event.currentTarget)
  const note = String(form.get('note') ?? '').trim()
  const body: ApiTuitionCreate = {
    area: String(form.get('area') ?? '').trim(),
    address: String(form.get('address') ?? '').trim(),
    students: readStudents(form),
    days: form.getAll('days').map(String) as ApiWeekday[],
    duration_hours: Number(form.get('duration') ?? 1.5),
    time_of_day: (form.get('time') as TimeOfDay | null) ?? 'evening',
    budget: Number(String(form.get('budget') ?? '').replace(/[^0-9]/g, '')),
    contact_phone: phoneDigits(String(form.get('contact_phone') ?? '')),
    gender_pref: (form.get('gender') as GenderPref | null) ?? 'any',
    note: note || null,
  }

  setError(null)
  setBusy(true)
  try {
    const post = await api<ApiTuition>('/tuitions', { method: 'POST', body })
    navigate(`/guardian/bids/${post.id}`, { replace: true })
  } catch (err) {
    setError(err instanceof ApiError ? err.message : 'Could not reach the server')
  } finally {
    setBusy(false)
  }
}
```

`body: ApiTuitionCreate` is typed, so a missing or misspelled field fails to
compile:

```ts
export interface ApiTuitionCreate {
  area: string
  address: string
  students: ApiStudentIn[]
  days: ApiWeekday[]
  duration_hours: number
  time_of_day: TimeOfDay
  budget: number
  /**
   * The number handed to the tutor whose bid is accepted. Required: a post
   * whose winner cannot reach the guardian is a dead end. Sent as the API
   * stores it, 01712345678.
   */
  contact_phone: string
  gender_pref: GenderPref
  note?: string | null
}
```

Every default (`?? 1.5`, `?? 'evening'`, `?? 'any'`) matches the
`defaultChecked` in the markup, so a field that somehow arrives empty still
produces a valid post.

The response carries the new post's id, so the guardian lands directly on its
(currently empty) bid list:

```tsx
navigate(`/guardian/bids/${post.id}`, { replace: true })
```

`replace: true` because Back must not return to a filled-in form that would post
a duplicate.

---

## 10.8 Dynamic students

```tsx
const [studentIds, setStudentIds] = useState([1])

function addStudent() {
  setStudentIds((ids) => [...ids, Math.max(...ids) + 1])
}

function removeStudent(id: number) {
  setStudentIds((ids) => ids.filter((x) => x !== id))
}
```

**The only real state in the form** is the *list of student ids* — not the
students' data, which lives in the DOM.

`Math.max(...ids) + 1` spreads the array into `Math.max`'s arguments, so the new
id is always higher than any existing one. Never reuse an id, even after a
removal — which is what keeps `key` stable (chapter 2):

```tsx
{studentIds.map((id, index) => (
  <StudentBlock
    key={id}
    groupId={id}
    index={index + 1}
    canRemove={studentIds.length > 1}
    onRemove={() => removeStudent(id)}
    defaultClass={index === 0 ? 'Class 9' : ''}
    initialSubjects={index === 0 ? INITIAL_SUBJECTS : []}
  />
))}
```

- `key={id}` — stable identity. Remove student 2 and student 3 keeps its own
  DOM, with its typed answers intact.
- `index={index + 1}` — the *displayed* number, which re-flows. Remove student 2
  and the old student 3 is displayed as "Student 2".

That split — **stable id for React, positional number for humans** — is exactly
right, and getting it backwards is the most common bug in dynamic form lists.

### Namespaced field names

`StudentBlock.tsx`:

```tsx
interface Props {
  /** Stable per-student id — names the radio groups so they never collide. */
  groupId: number
  /** 1-based position, shown in the heading; re-flows when one is removed. */
  index: number
  canRemove: boolean
  onRemove: () => void
  defaultClass?: string
  initialSubjects?: string[]
}

export default function StudentBlock({ groupId, index, canRemove, onRemove, defaultClass = '', initialSubjects = [] }: Props) {
  const group = `student-${groupId}`
```

```tsx
<input className="gpost__combo" name={`${group}-class`} list="class-options" defaultValue={defaultClass} required />
...
<input type="radio" name={`${group}-gender`} value={option.id} defaultChecked={i === 0} />
...
<input type="radio" name={`${group}-curriculum`} value={curriculum.id} defaultChecked={i === 0} />
...
<SubjectPicker initial={initialSubjects} name={`${group}-subjects`} />
```

So the fields are `student-1-class`, `student-2-class`, and so on.

**Radio groups are joined by `name`.** Without the prefix, every student's
gender radios would be one group — picking "Girl" for student 2 would unpick
student 1. This is a real HTML constraint that has nothing to do with React, and
the namespacing is the standard fix.

Then `readStudents` reverses the naming:

```tsx
function readStudents(form: FormData): ApiStudentIn[] {
  return studentIds.map((id) => {
    const group = `student-${id}`
    const curriculum = (form.get(`${group}-curriculum`) as CurriculumId | null) ?? 'bangla'
    return {
      class_label: String(form.get(`${group}-class`) ?? '').trim(),
      curriculum,
      medium: mediumOf(curriculum),
      gender: (form.get(`${group}-gender`) as ApiStudentGender | null) ?? 'boy',
      subjects: form.getAll(`${group}-subjects`).map(String),
    }
  })
}
```

It iterates `studentIds`, so a removed student is simply never read — even if a
stale DOM node somehow lingered.

### One `<datalist>`, shared

```tsx
{/* one shared list of class suggestions for every block */}
{index === 1 && (
  <datalist id="class-options">
    {CLASS_LEVELS.map((level) => (
      <option key={level} value={level} />
    ))}
  </datalist>
)}
```

Every student's class input has `list="class-options"`, but only the first block
renders the datalist. Duplicate ids in HTML are invalid, and seventeen copies of
the same seventeen options is waste.

### The `required` that slipped through

```tsx
<input
  className="gpost__combo"
  name={`${group}-class`}
  list="class-options"
  defaultValue={defaultClass}
  placeholder="Start typing — e.g. cla"
  required
/>
```

This `required` contradicts the page's own design note ("that is also why
nothing carries `required`"). In practice it's harmless, because the class field
is on step 0 and `problemWith(0)` would have caught an empty one before you
could submit — but it's a small inconsistency worth knowing about if you ever
reorder the steps.

---

## 10.9 Enter: advance, don't submit

```tsx
<form
  className="gpost__card"
  onSubmit={submit}
  ref={formRef}
  onKeyDown={(e) => {
    // A form with one submit button submits on Enter from any text field,
    // which across four steps would post from step one. Enter advances
    // instead, until the last step.
    //
    // `defaultPrevented` is what keeps the subject picker working: it
    // takes Enter to add a chip and calls preventDefault, but the event
    // still bubbles here, so without this the chip would be added *and*
    // the step advanced.
    const target = e.target as HTMLElement
    if (
      e.key === 'Enter' &&
      !e.defaultPrevented &&
      !last &&
      target.tagName !== 'TEXTAREA' &&
      target.tagName !== 'BUTTON'
    ) {
      e.preventDefault()
      goTo(step + 1)
    }
  }}
>
```

This is the best place in the codebase to learn **event bubbling**.

When you press a key in an input, the event fires on the input, then its parent,
then *its* parent, all the way up. That's bubbling. React uses the same model.
So an `onKeyDown` on the `<form>` sees keystrokes from every field inside it.

The four conditions:

| Condition | Why |
|---|---|
| `e.key === 'Enter'` | Only Enter. |
| `!e.defaultPrevented` | **Someone deeper already handled it.** |
| `!last` | On step 4, Enter should genuinely submit. |
| `tagName !== 'TEXTAREA'` | Enter means newline in a textarea. |
| `tagName !== 'BUTTON'` | Enter on a focused button means "click it". |

**`e.defaultPrevented`** is the subtle one. `SubjectPicker` handles Enter:

```tsx
if (event.key === 'Enter' || event.key === ',') {
  event.preventDefault()
  add(open && matches[active] ? matches[active] : draft)
  return
}
```

It calls `preventDefault()`, but the event **still bubbles** —
`preventDefault()` stops the *browser's default action*, not propagation.
(`stopPropagation()` is the one that stops bubbling.) So the form's handler
still runs, and `defaultPrevented` is how it knows to stand down.

Without that check: typing "Physics" and pressing Enter would add the chip *and*
jump to step 2. A genuinely confusing bug, prevented by one boolean.

`e.target as HTMLElement` — React types `target` as `EventTarget`, which has no
`tagName`. The assertion is safe because a keydown always originates on an
element.

---

## 10.10 `SubjectPicker` — the most intricate component in the app

It's a tag input with autocomplete, keyboard navigation, paste splitting, and —
crucially — it works inside an uncontrolled form. Here it is in full:

```tsx
import { useRef, useState } from 'react'
import { SUBJECT_OPTIONS } from '@/shared/data/guardian'
import './SubjectPicker.css'

const MAX_SUGGESTIONS = 6

/**
 * True when the draft could still grow into a longer subject — "Higher" can
 * become "Higher Math", so space should type a space rather than commit.
 */
function continuesASuggestion(draft: string) {
  const value = draft.trim().toLowerCase()
  if (!value) return false
  return SUBJECT_OPTIONS.some((option) => option.toLowerCase().startsWith(`${value} `))
}

/** Bolds the part of a suggestion that the guardian has typed so far. */
function Highlight({ text, query }: { text: string; query: string }) {
  const at = text.toLowerCase().indexOf(query.toLowerCase())
  if (!query.trim() || at === -1) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <mark className="spicker__mark">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  )
}

interface Props {
  initial: string[]
  /** Field name each chosen subject is submitted under — FormData.getAll(name). */
  name?: string
}

export default function SubjectPicker({ initial, name = 'subjects' }: Props) {
  const [subjects, setSubjects] = useState<string[]>(initial)
  const [draft, setDraft] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const query = draft.trim()
  const taken = subjects.map((s) => s.toLowerCase())
  const matches = SUBJECT_OPTIONS.filter(
    (option) =>
      option.toLowerCase().includes(query.toLowerCase()) && !taken.includes(option.toLowerCase()),
  ).slice(0, MAX_SUGGESTIONS)

  /** Typed text that matches nothing is still a valid subject. */
  const isNew =
    query.length > 0 && !SUBJECT_OPTIONS.some((o) => o.toLowerCase() === query.toLowerCase())

  function add(raw: string) {
    const value = raw.trim().replace(/,+$/, '').trim()
    if (!value) return
    setSubjects((current) =>
      current.some((s) => s.toLowerCase() === value.toLowerCase()) ? current : [...current, value],
    )
    setDraft('')
    setActive(0)
  }

  function remove(subject: string) {
    setSubjects((current) => current.filter((s) => s !== subject))
    inputRef.current?.focus()
  }
```

### The bridge back to `FormData`

```tsx
{subjects.map((subject) => (
  <span key={subject} className="spicker__tag">
    <input type="hidden" name={name} value={subject} />
    {subject}
    <button
      type="button"
      className="spicker__tagX"
      aria-label={`Remove ${subject}`}
      onClick={(event) => {
        event.stopPropagation()
        remove(subject)
      }}
    >
      ×
    </button>
  </span>
))}
```

**This is the key line:**

```tsx
<input type="hidden" name={name} value={subject} />
```

The component manages its chips in React state, but renders **one hidden input
per chip**, all with the same `name`. So `form.getAll('student-1-subjects')`
returns `['Physics', 'Higher Math']`.

That's how a stateful React component plugs into an uncontrolled `FormData`
form. Elegant, and worth remembering — it works for any custom control.

(A hidden input with a `value` and no `onChange` doesn't trigger React's
controlled-input warning, because the user can't type into it.)

### `event.stopPropagation()`

```tsx
onClick={(event) => {
  event.stopPropagation()
  remove(subject)
}}
```

The chip's container has its own click handler:

```tsx
<div className="spicker__field" onClick={() => inputRef.current?.focus()}>
```

Without `stopPropagation`, clicking × would remove the chip **and** bubble up
and focus the input. `stopPropagation()` stops the event travelling further —
the counterpart to `preventDefault()`, which stops the browser's default action.

### Keyboard handling

```tsx
function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!matches.length) return
    event.preventDefault()
    setOpen(true)
    setActive((i) => (event.key === 'ArrowDown' ? (i + 1) % matches.length : (i - 1 + matches.length) % matches.length))
    return
  }

  if (event.key === 'Escape') {
    setOpen(false)
    return
  }

  if (event.key === 'Enter' || event.key === ',') {
    event.preventDefault()
    add(open && matches[active] ? matches[active] : draft)
    return
  }

  // space commits unless the draft could still become a longer subject
  if (event.key === ' ' && query && !continuesASuggestion(draft)) {
    event.preventDefault()
    add(draft)
    return
  }

  if (event.key === 'Backspace' && !draft) {
    setSubjects((current) => current.slice(0, -1))
  }
}
```

**Wrapping with modulo.** `(i + 1) % matches.length` goes 0,1,2,0,1,2…
`(i - 1 + matches.length) % matches.length` goes backwards without ever going
negative — adding the length before taking the remainder is the standard trick,
since JavaScript's `%` keeps the sign of the left operand.

**Backspace on an empty draft deletes the last chip.** Standard tag-input
behaviour that everyone expects and nobody thinks about.

**The space key rule** is the cleverest bit:

```tsx
function continuesASuggestion(draft: string) {
  const value = draft.trim().toLowerCase()
  if (!value) return false
  return SUBJECT_OPTIONS.some((option) => option.toLowerCase().startsWith(`${value} `))
}
```

Space normally commits the chip — fast for "Physics", "Chemistry", "Biology".
But "Higher Math" and "Bangla 1st Paper" contain spaces. So before committing,
it asks: *could what I've typed still grow into a longer known subject?* Typing
"Higher" finds `"higher math"` starts with `"higher "`, so space types a space
instead of committing.

Note the trailing space in the template literal — `` `${value} ` `` — which is
what stops "Physic" matching "Physics".

### Paste splitting

```tsx
/** Pasting "Physics, Chemistry" should land as two chips. */
function onChange(event: React.ChangeEvent<HTMLInputElement>) {
  const value = event.target.value
  setOpen(true)
  setActive(0)
  if (!value.includes(',')) {
    setDraft(value)
    return
  }
  const parts = value.split(',')
  parts.slice(0, -1).forEach(add)
  setDraft(parts[parts.length - 1].trimStart())
}
```

`parts.slice(0, -1)` is everything but the last — each becomes a chip. The last
part stays as the draft, because `"Physics, Chem"` means Chem is still being
typed.

### `onMouseDown`, not `onClick`

```tsx
<li
  key={option}
  role="option"
  aria-selected={index === active}
  className={`spicker__option${index === active ? ' is-active' : ''}`}
  onMouseEnter={() => setActive(index)}
  // mousedown fires before blur, so the click is not swallowed
  onMouseDown={(event) => {
    event.preventDefault()
    add(option)
  }}
>
  <Highlight text={option} query={query} />
</li>
```

A classic autocomplete bug. The event order when clicking a suggestion is:

```
mousedown → blur → mouseup → click
```

The input's `onBlur` closes the list:

```tsx
onBlur={() => {
  add(draft)
  setOpen(false)
}}
```

So by the time `click` would fire, the `<li>` is gone and nothing happens.
Using `onMouseDown` — which fires *before* blur — catches it in time.
`event.preventDefault()` on the mousedown stops the input losing focus at all.

### `Highlight` — a component used as a function

```tsx
function Highlight({ text, query }: { text: string; query: string }) {
  const at = text.toLowerCase().indexOf(query.toLowerCase())
  if (!query.trim() || at === -1) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <mark className="spicker__mark">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  )
}
```

A small component declared in the same file and not exported. Perfectly normal
— components don't need their own files. It splits the text into three parts and
wraps the middle in `<mark>` (the semantic HTML element for highlighted text).

Case-insensitive search (`.toLowerCase()`) but the **original casing is
preserved** in the output, because the slices come from `text`, not from the
lowercased copy.

### Accessibility

```tsx
<input
  ref={inputRef}
  ...
  aria-label="Add a subject"
  aria-expanded={showList}
  aria-autocomplete="list"
  role="combobox"
/>
...
<ul className="spicker__list" role="listbox">
  <li role="option" aria-selected={index === active} ...>
```

`combobox` / `listbox` / `option` with `aria-expanded` and `aria-selected` is
the standard ARIA pattern for an autocomplete. A screen reader announces the
options and which one is active.

### The help line that knows when to shut up

```tsx
{/* The keyboard shortcuts were spelled out under every picker. Enter and
    comma are what anyone tries first, and the count is already visible
    as chips — so this says something only when nothing is chosen. */}
{subjects.length === 0 && <p className="spicker__help">Type a subject and press Enter.</p>}
```

Help text disappears once you've demonstrated you don't need it.

---

## 10.11 Seeding from the profile

```tsx
// Seeds the area, address and contact number, which a guardian posting their
// second tuition should not have to type again. The form waits for this to
// settle so the defaults are right on first paint.
const loadProfile = useCallback(
  (signal: AbortSignal) => api<ApiGuardianProfile>('/profiles/guardian', { signal }),
  [],
)
const profile = useAsync(loadProfile, { key: 'profile:guardian' })
```

```tsx
if (profile.loading) {
  return (
    <main className="page gpost">
      <PageHeader title="Post a tuition" />
      <p className="gpost__loading">Loading…</p>
    </main>
  )
}

const saved = profile.data
```

```tsx
defaultValue={saved?.area ?? ''}
defaultValue={saved?.default_address ?? ''}
defaultValue={saved?.phone ?? ''}
```

**The form waits for the profile**, and the comment says why: `defaultValue` is
only read on the first render. Render the form first and fill in later, and the
defaults would never appear. With a controlled form you could update them
afterwards — another example of the trade-off being a real choice, not a
preference.

---

## 10.12 Phone normalisation on both sides

```tsx
/** Digits only, so 017-1234 5678 and +8801712345678 compare the same. */
function phoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  const national = digits.startsWith('880') ? digits.slice(3) : digits
  return national.startsWith('0') ? national : `0${national}`
}
```

`/\D/g` is "any non-digit, globally". Then the country code is stripped and a
leading `0` ensured. `+880 1712345678`, `01712345678` and `017-1234 5678` all
become `01712345678`.

The backend does the identical thing — `app/security.py`:

```python
def normalise_phone(raw: str) -> str:
    """Store one canonical form: 01712345678.

    The UI shows a +880 prefix next to the national number, and people paste
    +8801712345678, 8801712345678 or 01712345678 interchangeably.
    """
    digits = "".join(ch for ch in raw if ch.isdigit())
    if digits.startswith("880"):
        digits = digits[3:]
    if not digits.startswith("0"):
        digits = "0" + digits
    return digits
```

The duplication is deliberate: the frontend normalises so it can validate the
length (`phone.length !== 11`) before sending, and the backend normalises
because it cannot trust that the frontend did.

The UI shows the prefix as static text beside the input:

```tsx
<div className="gpost__phone">
  <span className="gpost__phonePrefix" aria-hidden="true">
    +880
  </span>
  <input
    className="gpost__phoneInput"
    name="contact_phone"
    type="tel"
    inputMode="numeric"
    autoComplete="tel"
    defaultValue={saved?.phone ?? ''}
    placeholder="1712345678"
  />
</div>
```

`autoComplete="tel"` lets the browser offer a saved number. Small, free, and
most apps forget it.

---

## 10.13 Hidden, not unmounted

```tsx
<fieldset className="gpost__group" hidden={step !== 0}>
  <legend className="gpost__legend">Who needs the tutor</legend>
  ...
</fieldset>

<fieldset className="gpost__group" hidden={step !== 1}>
  ...
```

`hidden` is an HTML boolean attribute — `display: none`, plus removal from the
accessibility tree.

Compare with the conditional-rendering approach:

```tsx
{step === 0 && <fieldset>...</fieldset>}   // ✗ unmounts: FormData loses it
<fieldset hidden={step !== 0}>...</fieldset> // ✓ stays in the DOM
```

With `&&`, moving to step 2 would **remove step 1 from the DOM**, so `FormData`
wouldn't see it on submit, and going back would re-mount it blank.

Since the data lives in the DOM here, the DOM must stay. That's the trade-off
of uncontrolled forms, and this file pays it knowingly.

---

## 10.14 The footer

```tsx
<div className="gpost__foot">
  {last ? (
    <p className="gpost__privacy">
      <Lock /> Your number stays hidden until you accept a bid.
    </p>
  ) : (
    <span className="gpost__privacy" />
  )}

  <div className="gpost__actions">
    {step === 0 ? (
      <Link className="btn btn--ghost" to="/guardian/tuitions">
        Cancel
      </Link>
    ) : (
      <button type="button" className="btn btn--ghost" onClick={() => goTo(step - 1)}>
        <ArrowLeft />
        Back
      </button>
    )}

    {last ? (
      <button className="btn btn--accent" type="submit" disabled={busy}>
        {busy ? 'Posting…' : 'Post tuition'}
      </button>
    ) : (
      <button type="button" className="btn btn--primary" onClick={() => goTo(step + 1)}>
        Next
        <ArrowRight />
      </button>
    )}
  </div>
</div>
```

```tsx
const last = step === STEPS.length - 1
```

- Step 0: Cancel is a `<Link>` (leaving the page), not a button.
- Steps 0–2: Next is `type="button"` — it must not submit.
- Step 3: `type="submit"`, so Enter and the button agree.
- The empty `<span className="gpost__privacy" />` holds the grid column so the
  buttons don't shift when the privacy line appears.

---

## 10.15 Controlled vs uncontrolled: the summary

| Use **controlled** when | Use **uncontrolled** when |
|---|---|
| Live validation as you type | Validation at submit (or per step) |
| A character counter or preview | Nothing depends on the value live |
| One field affects another | Fields are independent |
| You need to reset programmatically | Defaults come from fetched data |
| Few fields | Many fields |

`BidModal`: 2 fields, 4 dependent displays → **controlled**.
`PostTuition` / `TeachingProfile`: ~20 fields, nothing dependent → **uncontrolled**.

And `SubjectPicker` shows the hybrid: internally controlled React state, exposed
to the outer uncontrolled form through hidden inputs.

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **Uncontrolled input** | Value lives in the DOM; `defaultValue`/`defaultChecked`. |
| **`FormData`** | Browser API that reads every named field of a form. |
| **`.get()` / `.getAll()`** | One value / all values for a name. |
| **Hidden input bridge** | `<input type="hidden">` exposing React state to `FormData`. |
| **Event bubbling** | Events travel up from target to ancestors. |
| **`e.defaultPrevented`** | A deeper handler already called `preventDefault()`. |
| **`stopPropagation()`** | Stop the event bubbling further. |
| **`preventDefault()`** | Stop the browser's default action (bubbling continues). |
| **`hidden` attribute** | Hide without unmounting — keeps the DOM value. |
| **Radio group `name`** | Shared `name` joins radios; namespace them per instance. |
| **`onMouseDown` vs `onClick`** | mousedown precedes blur — needed for click-to-select lists. |
| **Modulo wrapping** | `(i + 1) % n` to cycle a list index. |
| **`combobox` / `listbox` / `option`** | The ARIA pattern for an autocomplete. |
| **`autoComplete`** | Lets the browser offer saved values. |

Next: [11 — Reviewing bids](11-reviewing-bids.md)
