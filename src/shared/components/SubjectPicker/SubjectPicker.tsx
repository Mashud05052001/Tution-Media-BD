import { useRef, useState } from 'react'
import { SUBJECT_OPTIONS } from '@/shared/data/guardian'
import './SubjectPicker.css'

const MAX_SUGGESTIONS = 6

/**
 * The subjects most tuitions ask for, offered as one-tap chips.
 *
 * On a phone the picker meant opening the keyboard and typing for every
 * subject, which for "Physics, Chemistry, Math" is three rounds of it. Most
 * posts are drawn from this short list, so it is put under the thumb.
 */
const POPULAR = [
  'Mathematics',
  'English',
  'Physics',
  'Chemistry',
  'Higher Math',
  'Biology',
  'Bangla',
  'ICT',
  'Science',
  'Accounting',
]
const MAX_QUICK = 6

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

  const showList = open && (matches.length > 0 || isNew)
  const quick = POPULAR.filter((option) => !taken.includes(option.toLowerCase())).slice(
    0,
    MAX_QUICK,
  )

  return (
    <div className="spicker">
      <div className="spicker__field" onClick={() => inputRef.current?.focus()}>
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

        <input
          ref={inputRef}
          className="spicker__input"
          type="text"
          value={draft}
          onChange={onChange}
          onKeyDown={onKeyDown}
          // Opens on typing, not on focus. The quick-add chips below already
          // offer the common subjects, and a list dropped open on focus covered
          // them — and any error under the field.
          onBlur={() => {
            add(draft)
            setOpen(false)
          }}
          placeholder={subjects.length ? 'Add another…' : 'Type a subject — e.g. ma for Math'}
          aria-label="Add a subject"
          aria-expanded={showList}
          aria-autocomplete="list"
          role="combobox"
        />
      </div>

      {showList && (
        <ul className="spicker__list" role="listbox">
          {matches.map((option, index) => (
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
          ))}

          {isNew && (
            <li
              className="spicker__option spicker__option--new"
              onMouseDown={(event) => {
                event.preventDefault()
                add(draft)
              }}
            >
              Add “<strong>{query}</strong>” as a new subject
            </li>
          )}
        </ul>
      )}

      {/* The keyboard shortcuts were spelled out under every picker. Enter and
          comma are what anyone tries first, and the count is already visible
          as chips — so this says something only when nothing is chosen. */}
      {subjects.length === 0 && (
        <p className="spicker__help">Type a subject and press Enter, or tap one below.</p>
      )}

      {quick.length > 0 && (
        <div className="spicker__quick">
          {quick.map((option) => (
            <button
              key={option}
              type="button"
              className="spicker__quickChip"
              onClick={() => add(option)}
            >
              <span aria-hidden="true">+</span>
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
