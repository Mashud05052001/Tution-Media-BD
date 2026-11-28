import { useState } from 'react'
import { displayPhone, isValidPhone, PHONE_PROBLEM } from './phone'
import './form.css'

interface Props {
  name: string
  defaultValue?: string | null
  /** An empty box is fine; only a half-typed number is a problem. */
  optional?: boolean
  id?: string
  /**
   * A problem the form found on submit. Shown in place of the box's own
   * check rather than under it, so there is never the same sentence twice.
   */
  error?: string | null
}

/**
 * +880 and the rest of the number, spaced as it is read aloud.
 *
 * Formats while typing, and says what is wrong when the reader leaves the
 * box rather than on the first keystroke — "1" is not a mistake, it is the
 * start of a number.
 */
export default function PhoneInput({ name, defaultValue, optional = false, id, error }: Props) {
  const [value, setValue] = useState(() => displayPhone(defaultValue))
  const [touched, setTouched] = useState(false)
  const valid = isValidPhone(value)
  const message = error ?? (touched && (value ? !valid : !optional) ? PHONE_PROBLEM : null)
  const bad = Boolean(message)

  return (
    <div className="fphone-wrap">
      <div className={`fphone${bad ? ' is-invalid' : ''}`}>
        <span className="fphone__cc" aria-hidden="true">
          +880
        </span>
        <input
          id={id}
          className="fphone__input"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          name={name}
          value={value}
          placeholder="1712 345678"
          aria-invalid={bad || undefined}
          onChange={(e) => {
            const next = displayPhone(e.target.value)
            setValue(next)
            // Correcting a flagged number clears the flag as soon as it is
            // right, not only on the next blur.
            if (touched && isValidPhone(next)) setTouched(false)
          }}
          onBlur={() => setTouched(true)}
        />
        {valid && (
          <span className="fphone__ok" title="Looks right" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2">
              <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        )}
      </div>
      {message && (
        <p className="ferr" role="alert">
          {message}
        </p>
      )}
    </div>
  )
}
