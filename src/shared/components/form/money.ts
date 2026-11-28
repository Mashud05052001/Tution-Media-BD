/** "5000" -> "5,000". Anything that is not a digit is dropped. */
export function formatTaka(raw: string | number): string {
  const digits = String(raw).replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 7)
  return digits ? Number(digits).toLocaleString('en-US') : ''
}

/** "৳5,000" or "5000" -> 5000; 0 when there is no number. */
export function parseTaka(raw: string): number {
  return Number(raw.replace(/\D/g, '')) || 0
}
