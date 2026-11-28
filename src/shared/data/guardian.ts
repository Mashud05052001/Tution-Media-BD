/** Fixed option lists for the guardian's post-a-tuition form. */

import type { PostStatus } from '@/shared/types'

export const STATUS_LABEL: Record<PostStatus, string> = {
  open: 'Open for bids',
  reviewing: 'Reviewing bids',
  filled: 'Tutor hired',
}

/* ---------- options for the post-a-tuition form ---------- */

export const CLASS_LEVELS = [
  'Play / Nursery',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10 / SSC',
  'HSC 1st Year',
  'HSC 2nd Year',
  'O Level',
  'AS Level',
  'A Level',
  'Admission Test',
]

export const SUBJECT_OPTIONS = [
  'Mathematics',
  'Higher Math',
  'General Math',
  'Physics',
  'Chemistry',
  'Biology',
  'Science',
  'English',
  'English Language',
  'English Literature',
  'Bangla',
  'Bangla 1st Paper',
  'Bangla 2nd Paper',
  'ICT',
  'Accounting',
  'Economics',
  'Statistics',
  'Business Studies',
  'Religion',
  'Arabic',
  'Quran Sharif',
  'Islamic Studies',
  'Social Science',
  'Geography',
]

/** The Bangladeshi week runs Saturday to Friday. */
export const WEEK_DAYS = [
  { id: 'sat', label: 'Sat' },
  { id: 'sun', label: 'Sun' },
  { id: 'mon', label: 'Mon' },
  { id: 'tue', label: 'Tue' },
  { id: 'wed', label: 'Wed' },
  { id: 'thu', label: 'Thu' },
  { id: 'fri', label: 'Fri' },
]

export const STUDENT_GENDERS = [
  { id: 'boy', label: 'Boy' },
  { id: 'girl', label: 'Girl' },
  { id: 'both', label: 'Both' },
]

export const DURATION_OPTIONS = ['1h', '1.5h', '2h', '2.5h']

export const GENDER_OPTIONS = [
  { id: 'any', label: 'No preference' },
  { id: 'male', label: 'Male tutor' },
  { id: 'female', label: 'Female tutor' },
]

