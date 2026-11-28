import { useState } from 'react'
import { formatTaka, parseTaka } from './money'
import './form.css'

interface Props {
  name: string
  defaultValue?: number | string | null
  label?: string
  /** Called with the parsed amount on every change — 0 when empty. */
  onValue?: (amount: number) => void
  size?: 'md' | 'lg'
  /** Shows "/month" after the number. */
  perMonth?: boolean
}

/**
 * A taka amount, grouped as it is typed.
 *
 * "25000" and "2500" are one keystroke apart and a factor of ten apart in
 * meaning; the comma is what lets the eye catch the difference before the
 * form is sent. Submits the formatted text — every reader of these fields
 * already strips non-digits.
 */
export default function MoneyInput({
  name,
  defaultValue,
  label,
  onValue,
  size = 'lg',
  perMonth = true,
}: Props) {
  const [value, setValue] = useState(() => formatTaka(defaultValue ?? ''))

  return (
    <div className={`fmoney fmoney--${size}`}>
      <span className="fmoney__cc" aria-hidden="true">
        ৳
      </span>
      <input
        className="fmoney__input"
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        aria-label={label}
        onChange={(e) => {
          const next = formatTaka(e.target.value)
          setValue(next)
          onValue?.(parseTaka(next))
        }}
      />
      {perMonth && <span className="fmoney__per">/month</span>}
    </div>
  )
}
