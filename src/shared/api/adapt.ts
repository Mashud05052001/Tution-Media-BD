/**
 * Converts wire shapes into the view models the components already render.
 *
 * The cards were built against pre-formatted strings — `৳5,000`, `2h ago`,
 * `1.5h/day`. Rather than rewrite every component, the formatting happens
 * once here, at the boundary.
 */

import type {
  ApiBid,
  ApiBidWithTutor,
  ApiStudent,
  ApiTuition,
  ApiWeekday,
} from '@/shared/api/types'
import type { Bid, PostedTuition, Student, Tuition, TutorBid } from '@/shared/types'

const DAY_LABEL: Record<ApiWeekday, string> = {
  sat: 'Sat',
  sun: 'Sun',
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
}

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

function adaptBid(b: ApiBid): Bid {
  return {
    amount: taka(b.amount),
    status: b.status,
    message: b.message ?? '',
    placedLabel: timeAgo(b.created_at),
    // Defaulted, because a cached response written before the API carried
    // these fields would otherwise make every declined bid look chargeable.
    rebidRequired: b.rebid_required ?? false,
    rebidFee: b.rebid_fee ? taka(b.rebid_fee) : '',
  }
}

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
    id: String(t.id),
    code: t.code,
    area: t.area,
    address: t.address,
    postedLabel: timeAgo(t.created_at),
    students,
    isMatch: areaMatches && anySubjectMatches,
    days: dayLabels(t.days),
    duration: durationLabel(t.duration_hours),
    timeOfDay: t.time_of_day,
    salary: taka(t.budget),
    bidCountLabel: plural(t.bid_count, 'bid placed', 'bids placed'),
    genderPref: t.gender_pref,
    note: t.note ?? '',
    saved: t.saved,
    bid: t.my_bid ? adaptBid(t.my_bid) : undefined,
  }
}

/** Guardian-facing card for their own post. */
export function adaptPostedTuition(t: ApiTuition): PostedTuition {
  return {
    id: String(t.id),
    code: t.code,
    area: t.area,
    address: t.address,
    postedLabel: timeAgo(t.created_at),
    students: t.students.map((s) => adaptStudent(s, [])),
    days: dayLabels(t.days),
    duration: durationLabel(t.duration_hours),
    timeOfDay: t.time_of_day,
    budget: taka(t.budget),
    bidCountLabel:
      t.bid_count === 0 ? 'No bids yet' : plural(t.bid_count, 'bid received', 'bids received'),
    bidCount: t.bid_count,
    status: t.status,
    genderPref: t.gender_pref,
  }
}

/** One received bid, as the guardian compares them. */
export function adaptTutorBid(b: ApiBidWithTutor, budget: number): TutorBid {
  const delta = b.amount - budget
  const vsBudget =
    delta === 0
      ? 'Matches your budget'
      : delta < 0
        ? `${taka(-delta)} below budget`
        : `${taka(delta)} above budget`

  return {
    id: String(b.id),
    tutorId: b.tutor.id,
    name: b.tutor.name,
    initials: initialsOf(b.tutor.name),
    institution: b.tutor.institution ?? '',
    rating: b.tutor.rating != null ? b.tutor.rating.toFixed(1) : '—',
    reviews: plural(b.tutor.review_count, 'review', 'reviews'),
    experience:
      b.tutor.experience_years != null
        ? `${b.tutor.experience_years} yrs teaching`
        : 'New tutor',
    verified: b.tutor.verified,
    amount: taka(b.amount),
    vsBudget,
    message: b.message ?? '',
    subjects: b.tutor.subjects,
    status: b.status,
    // Formatted here so the card does not have to know the storage form.
    // Empty rather than null, because the card tests it for truthiness and an
    // empty string is what "nothing to show" looks like everywhere else here.
    phone: b.tutor.phone ? `+880${b.tutor.phone.replace(/^0/, '')}` : '',
  }
}

/**
 * Which of the six avatar colours a person gets (`.tone-0` … `.tone-5`).
 *
 * Hashed from the name, so the same person is the same colour everywhere —
 * on a guardian's list of bids and in the chat that follows. A column of
 * identical navy discs made two people in a list easy to confuse.
 */
export function avatarTone(name: string): number {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return hash % 6
}
