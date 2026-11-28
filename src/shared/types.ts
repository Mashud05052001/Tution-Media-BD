export type CurriculumId = 'bangla' | 'english' | 'british' | 'madrasha'

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night'

export type GenderPref = 'any' | 'male' | 'female'

/** Who is being taught — 'both' covers siblings of different genders. */
export type StudentGender = 'boy' | 'girl'

/**
 * One child in a post. Siblings are frequently in different classes on
 * different curricula, so class, medium and subjects belong per student.
 */
export interface Student {
  classLabel: string
  curriculum: CurriculumId
  medium: string
  gender: StudentGender
  subjects: string[]
  /** Of those subjects, the ones the signed-in tutor teaches. */
  matchedSubjects: string[]
}

export type Role = 'guardian' | 'tutor'

export type BidStatus = 'pending' | 'shortlisted' | 'accepted' | 'declined'

/** A bid the tutor has already placed, shown as a static state on the card. */
export interface Bid {
  amount: string
  status: BidStatus
  message: string
  placedLabel: string
  /** Bidding again on this post costs money — see the API's rebid rule. */
  rebidRequired: boolean
  /** Already formatted, e.g. "৳50". Empty when nothing is owed. */
  rebidFee: string
}

/**
 * Every field is display-ready. Nothing here is computed at runtime — this is
 * a design snapshot, so numbers arrive already formatted.
 */
export interface Tuition {
  id: string
  code: string
  area: string
  /** Street-level location, so a tutor can judge the commute before bidding. */
  address: string
  postedLabel: string
  students: Student[]
  isMatch: boolean
  /** The exact weekdays, Saturday-first as the week runs in Bangladesh. */
  days: string[]
  duration: string
  timeOfDay: TimeOfDay
  salary: string
  bidCountLabel: string
  genderPref: GenderPref
  note: string
  saved: boolean
  bid?: Bid
}

/* ---------- guardian side ---------- */

export type PostStatus = 'open' | 'reviewing' | 'filled'

/** A tuition the signed-in guardian has posted. */
export interface PostedTuition {
  id: string
  code: string
  area: string
  address: string
  postedLabel: string
  students: Student[]
  days: string[]
  duration: string
  timeOfDay: TimeOfDay
  budget: string
  bidCountLabel: string
  bidCount: number
  status: PostStatus
  genderPref: GenderPref
}

/** A tutor's bid as the guardian sees it. */
export interface TutorBid {
  id: string
  /** The tutor themselves, which is who a thread is opened with. */
  tutorId: number
  name: string
  initials: string
  institution: string
  rating: string
  reviews: string
  experience: string
  verified: boolean
  amount: string
  vsBudget: string
  message: string
  subjects: string[]
  status: BidStatus
  /** Already dialable, e.g. "+880 1712345678". Empty until hired. */
  phone: string
}

/* ---------- chrome shared by both roles ---------- */

export interface Notification {
  id: string
  title: string
  meta: string
}

/** Everything the account page renders, per role. */
export interface ProfileView {
  name: string
  initials: string
  roleLabel: string
  meta: string
  memberSince: string
  /** `to` makes the tile a link, for a number with a page behind it. */
  stats: { value: string; label: string; to?: string }[]
  /** Drives the progress bar and the nudge under it. */
  completeness: { percent: number; note: string }
  /** Optional chip rows — what a tutor teaches, where and when. */
  chipGroups?: { label: string; items: string[] }[]
  details: { label: string; value: string }[]
  verification: { label: string; note: string; done: boolean }[]
  preferences: { label: string; note: string; on: boolean }[]
}
