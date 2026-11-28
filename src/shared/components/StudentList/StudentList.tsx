import { curriculumOf } from '@/shared/data/tuitions'
import type { Student } from '@/shared/types'
import './StudentList.css'

const GENDER_LABEL: Record<Student['gender'], string> = {
  boy: 'Boy',
  girl: 'Girl',
}

interface Props {
  students: Student[]
  /** Tutor-facing surfaces tint the subjects this tutor already teaches. */
  highlightMatches?: boolean
  /**
   * Off when the surrounding screen has already named the class — the bid
   * sheet's heading does, and printing it again two lines below made a
   * single-student post say "Class 9" twice before any new information.
   */
  showClass?: boolean
}

/**
 * One block per student — class, medium, gender and subjects. Used on both
 * boards and in the bid sheet so siblings read the same way everywhere.
 */
export default function StudentList({
  students,
  highlightMatches = false,
  showClass = true,
}: Props) {
  const multi = students.length > 1

  return (
    <ul className="slist">
      {students.map((student, index) => (
        <li key={`${student.classLabel}-${index}`} className="slist__student">
          <p className="slist__head">
            {multi && (
              <span className="slist__no" aria-hidden="true">
                {index + 1}
              </span>
            )}
            <span
              className="slist__dot"
              style={{ background: curriculumOf(student.curriculum).color }}
              aria-hidden="true"
            />
            {showClass && (
              <>
                <span className="slist__class">{student.classLabel}</span>
                <span className="slist__bullet" aria-hidden="true" />
              </>
            )}
            <span className="slist__medium">{curriculumOf(student.curriculum).label}</span>
            <span className="slist__bullet" aria-hidden="true" />
            {GENDER_LABEL[student.gender]}
          </p>

          <ul className="slist__subjects">
            {student.subjects.map((subject) => (
              <li
                key={subject}
                className={`slist__subject${
                  highlightMatches && student.matchedSubjects.includes(subject) ? ' is-match' : ''
                }`}
              >
                {subject}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
