/**
 * How people reach the team behind TuitionBD. One place, so the footer, the
 * Support page and the legal pages never disagree about it.
 */
export const SITE = {
  name: 'TuitionBD',
  city: 'Sylhet, Bangladesh',
  supportEmail: 'masudmahi05050@gmail.com',
  /** As dialled locally; wa.me wants it with the country code, see below. */
  whatsappLocal: '01643309139',
  /** The date the Terms and Privacy pages last changed. */
  policiesUpdated: '28 November 2026',
}

/** 01643309139 → 8801643309139, the form wa.me expects. */
export const whatsappNumber = `880${SITE.whatsappLocal.replace(/^0/, '')}`

/** A wa.me link, with an opening line already typed so the chat is not blank. */
export function whatsappLink(text = 'Hi TuitionBD, I need help with '): string {
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`
}

/** 01643309139 → +880 1643-309139, for display. */
export const whatsappDisplay = `+880 ${SITE.whatsappLocal.slice(1, 5)}-${SITE.whatsappLocal.slice(5)}`

/** A mailto link with a subject line filled in. */
export function supportMailto(subject = 'TuitionBD support'): string {
  return `mailto:${SITE.supportEmail}?subject=${encodeURIComponent(subject)}`
}
