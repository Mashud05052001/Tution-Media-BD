/**
 * Fixed option lists the tuition forms and filters are built from, plus the
 * one-line summary helpers the cards share. Everything that varies per
 * account now comes from the API — see shared/api.
 */

import type { CurriculumId, Student, TimeOfDay } from '@/shared/types'

export const CURRICULA: { id: CurriculumId; label: string; color: string }[] = [
  { id: 'bangla', label: 'Bangla Medium', color: 'var(--ok-500)' },
  { id: 'english', label: 'English Medium', color: 'var(--blue-600)' },
  { id: 'british', label: 'British', color: 'var(--violet-500)' },
  { id: 'madrasha', label: 'Madrasha', color: 'var(--amber-500)' },
]

export const SORTS = ['Newest', 'Highest Pay', 'Most Bids', 'Fewest Bids']

/**
 * Sylhet city, roughly centre outwards.
 *
 * These seed the pickers; the API accepts anything typed and creates the area
 * on first use, so somewhere not listed still works and the list can grow
 * without a release. Posts created before the move still carry their old area
 * name — nothing here rewrites them.
 */
export const AREAS = [
  'Zindabazar',
  'Bandar Bazar',
  'Chowhatta',
  'Ambarkhana',
  'Subid Bazar',
  'Uposhohor',
  'Mirabazar',
  'Kumarpara',
  'Rikabibazar',
  'Lamabazar',
  'Shibganj',
  'Tilagarh',
  'Pathantula',
  'Akhalia',
  'Majortila',
  'Modina Market',
  'Shahi Eidgah',
  'Sobhanighat',
  'Dargah Mahalla',
  'Khadimnagar',
]

export const TIMES: { id: TimeOfDay; label: string }[] = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  // After dinner, roughly 8 to 10 pm — common for tuition, and not what
  // "evening" says.
  { id: 'night', label: 'Night' },
]

/** "Class 9" for one student, "Class 9  +  Class 6" for siblings. */
export function classSummary(students: Student[]) {
  return students.map((student) => student.classLabel).join('  +  ')
}

/** Every subject across the students, de-duplicated, for one-line summaries. */
export function subjectSummary(students: Student[]) {
  return [...new Set(students.flatMap((student) => student.subjects))].join(', ')
}

export function curriculumOf(id: CurriculumId) {
  return CURRICULA.find((c) => c.id === id)!
}

/* ---------- options for the tutor's teaching profile ---------- */

export const TRAVEL_OPTIONS = ['2 km', '5 km', '10 km', 'Anywhere in Sylhet']

export const EXPERIENCE_OPTIONS = [
  'Less than a year',
  '1 year',
  '2 years',
  '3 years',
  '4 years',
  '5+ years',
]
