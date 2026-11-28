/**
 * Bangladeshi mobile numbers, in the three forms people type them.
 *
 * The API normalises whatever it is sent, but it does not check length — so
 * "123" used to save as "0123" and only failed later, when a tutor tried to
 * call it. These are the checks the form makes before it gets that far.
 */

/** Digits only, national form: "+880 1712-345678" -> "01712345678". */
export function phoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  const national = digits.startsWith('880') ? digits.slice(3) : digits
  return national.startsWith('0') ? national : `0${national}`
}

/** 11 digits starting 013–019 — every mobile operator in the country. */
export function isValidPhone(raw: string): boolean {
  const d = phoneDigits(raw)
  return d.length === 11 && /^01[3-9]/.test(d)
}

/** What sits after the fixed +880: "01712345678" -> "1712 345678". */
export function displayPhone(raw: string | null | undefined): string {
  const d = phoneDigits(raw ?? '').replace(/^0/, '').slice(0, 10)
  return d.length > 4 ? `${d.slice(0, 4)} ${d.slice(4)}` : d
}

/** The one sentence every phone field shows when the number is wrong. */
export const PHONE_PROBLEM = 'Enter a mobile number like 1712 345678 — 10 digits after +880.'
