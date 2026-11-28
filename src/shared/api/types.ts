/**
 * Wire shapes, exactly as the API sends them (snake_case).
 *
 * Kept separate from shared/types.ts, which describes what the components
 * render. adapt.ts converts between the two — that is where raw numbers
 * become the display strings the cards were built around.
 */

import type { CurriculumId, GenderPref, TimeOfDay } from '@/shared/types'

export type ApiRole = 'guardian' | 'tutor'
export type ApiWeekday = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri'
export type ApiBidStatus = 'pending' | 'shortlisted' | 'accepted' | 'declined'
export type ApiPostStatus = 'open' | 'reviewing' | 'filled'
export type ApiStudentGender = 'boy' | 'girl'

export interface ApiToken {
  access_token: string
  token_type: string
  role: ApiRole
  user_id: number
  /** True only when this response created the account. */
  is_new: boolean
}

export interface ApiMe {
  id: number
  /** Null on an account created through Google until its owner adds one. */
  phone: string | null
  full_name: string
  email: string | null
  role: ApiRole
  created_at: string
}

export interface ApiStudent {
  id: number
  class_label: string
  curriculum: CurriculumId
  medium: string
  gender: ApiStudentGender
  subjects: string[]
}

export interface ApiBid {
  id: number
  post_id: number
  amount: number
  message: string | null
  status: ApiBidStatus
  created_at: string
  /**
   * When the guardian last ruled on it. Null while a bid is still waiting,
   * which is what separates "placed three days ago, no answer" from "turned
   * down three days ago".
   */
  decided_at: string | null
  /** How many bids this tutor has placed on this post. The first was free. */
  attempts: number
  /**
   * Whether bidding on this post again costs money — true only for a decline
   * that has not been paid past. Editing a bid nobody has ruled on is free.
   */
  rebid_required: boolean
  /** Quoted by the API so the button can name the price. */
  rebid_fee: number
}

/** A guardian's rating of the tutor they hired, for one tuition. */
export interface ApiReview {
  id: number
  post_id: number
  tutor_id: number
  rating: number
  comment: string | null
  created_at: string
  updated_at: string | null
  /** Who wrote it. Null where the API has not been asked to name them. */
  guardian_name: string | null
}

export interface ApiTuition {
  id: number
  code: string
  area: string
  address: string
  students: ApiStudent[]
  days: ApiWeekday[]
  duration_hours: number
  time_of_day: TimeOfDay
  budget: number
  gender_pref: GenderPref
  note: string | null
  status: ApiPostStatus
  created_at: string
  bid_count: number
  guardian_name: string
  saved: boolean
  my_bid: ApiBid | null
  /**
   * Present only once the viewer has earned it — see the API's privacy rule.
   * Null when they have earned it but the guardian has not added a number,
   * which is the case for every account created through Google until its
   * owner fills one in.
   */
  guardian_phone?: string | null
}

export interface ApiTutorSummary {
  id: number
  name: string
  institution: string | null
  experience_years: number | null
  rating: number | null
  review_count: number
  verified: boolean
  subjects: string[]
  /**
   * The mirror of the guardian-phone rule: sent only once this bid has been
   * accepted. Null before that, and null afterwards too when the tutor signed
   * in with Google and has never added a number.
   */
  phone: string | null
}

export interface ApiBidWithTutor {
  id: number
  amount: number
  message: string | null
  status: ApiBidStatus
  created_at: string
  tutor: ApiTutorSummary
}

export type ApiNotificationKind =
  | 'bid_placed'
  | 'bid_shortlisted'
  | 'bid_accepted'
  | 'bid_declined'
  | 'message'
  /** A guardian rated the tutor they hired. */
  | 'review'

export interface ApiNotification {
  id: number
  title: string
  meta: string | null
  /**
   * The post this is about, so the bell can link to it. Null on rows written
   * before the column existed, which render as plain text rather than a link.
   */
  post_id: number | null
  /**
   * What happened. Null on rows written before the column existed; those fall
   * back to the post. See shared/api/notifications.ts for the routing.
   */
  kind: ApiNotificationKind | null
  thread_id: number | null
  read_at: string | null
  created_at: string
}

/* ---------- messaging ---------- */

/** The other person in a thread, as the API is willing to show them. */
export interface ApiParty {
  id: number
  name: string
  role: ApiRole
  /** Institution for a tutor, area for a guardian. */
  subtitle: string | null
  /** Present only once a bid between the two has been accepted. */
  phone: string | null
}

export interface ApiMessage {
  id: number
  conversation_id: number
  sender_id: number
  body: string
  read_at: string | null
  created_at: string
}

export interface ApiThread {
  id: number
  post_id: number
  post_code: string
  post_title: string
  other: ApiParty
  last_message: string | null
  last_message_at: string | null
  unread: number
  hired: boolean
}

/* ---------- updates ---------- */

/** An accepted bid, from whichever side is asking. */
export interface ApiEngagement {
  bid_id: number
  post_id: number
  post_code: string
  post_title: string
  area: string
  address: string
  students: ApiStudent[]
  days: ApiWeekday[]
  duration_hours: number
  time_of_day: TimeOfDay
  amount: number
  budget: number
  decided_at: string | null
  other: ApiParty
  thread_id: number | null
  unread: number
  /**
   * The rating this arrangement has been given, 1-5, or null for none yet.
   * Sent to both sides — the guardian's card opens the stars in the right
   * state, the tutor's shows what they were given.
   */
  my_rating: number | null
  my_rating_comment: string | null
}

export interface ApiUpdates {
  engagements: ApiEngagement[]
  threads: ApiThread[]
  unread_messages: number
}

export interface ApiUnreadCount {
  unread: number
}

export interface ApiTutorProfile {
  user_id: number
  full_name: string
  phone: string | null
  institution: string | null
  experience_years: number | null
  bio: string | null
  gender: GenderPref | null
  rate_from: number | null
  rate_to: number | null
  travel_km: number | null
  free_days: ApiWeekday[]
  times_of_day: TimeOfDay[]
  classes: string[]
  curricula: CurriculumId[]
  rating: number | null
  review_count: number
  subjects: string[]
  areas: string[]
}

export interface ApiGuardianProfile {
  user_id: number
  full_name: string
  /** A contact detail now, not a credential — null until its owner sets it. */
  phone: string | null
  email: string | null
  area: string | null
  default_address: string | null
  preferred_language: string | null
}

export interface ApiStudentIn {
  class_label: string
  curriculum: CurriculumId
  medium: string
  gender: ApiStudentGender
  subjects: string[]
}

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
