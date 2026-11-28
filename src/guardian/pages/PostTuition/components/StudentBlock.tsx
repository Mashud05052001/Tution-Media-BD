import SubjectPicker from '@/shared/components/SubjectPicker/SubjectPicker'
import FieldError from '@/shared/components/form/FieldError'
import { CLASS_LEVELS, STUDENT_GENDERS } from '@/shared/data/guardian'
import { CURRICULA } from '@/shared/data/tuitions'
import './StudentBlock.css'

interface Props {
  /** Stable per-student id — names the radio groups so they never collide. */
  groupId: number
  /** 1-based position, shown in the heading; re-flows when one is removed. */
  index: number
  canRemove: boolean
  onRemove: () => void
  defaultClass?: string
  initialSubjects?: string[]
  /** The form's inline problem for a field of this block, if any. */
  messageFor?: (field: string) => string | null
}

/**
 * The class list, in the stages a parent thinks in.
 *
 * It was a free-text box with a datalist, which a phone renders as a keyboard
 * and, at best, a strip of guesses — "Start typing — e.g. cla" was the hint
 * it needed. A native select opens the phone's own picker and cannot be
 * misspelt.
 */
const CLASS_GROUPS: { label: string; match: (level: string) => boolean }[] = [
  { label: 'Primary', match: (l) => /Nursery|Class [1-5]$/.test(l) },
  { label: 'Secondary', match: (l) => /Class ([6-9]|10)/.test(l) },
  { label: 'College', match: (l) => l.startsWith('HSC') },
  { label: 'English medium', match: (l) => /Level/.test(l) },
  { label: 'Other', match: (l) => l.startsWith('Admission') },
]

/**
 * One student's requirements. Siblings often sit in different classes and
 * need different subjects, so each block carries its own class, curriculum,
 * subjects and gender.
 */
export default function StudentBlock({
  groupId,
  index,
  canRemove,
  onRemove,
  defaultClass = '',
  initialSubjects = [],
  messageFor = () => null,
}: Props) {
  const group = `student-${groupId}`
  const grouped = new Set(CLASS_GROUPS.flatMap((g) => CLASS_LEVELS.filter(g.match)))
  const ungrouped = CLASS_LEVELS.filter((level) => !grouped.has(level))

  return (
    <div className="sblock">
      <div className="sblock__head">
        <span className="sblock__badge">{index}</span>
        <h3 className="sblock__title">Student {index}</h3>
        {canRemove && (
          <button type="button" className="sblock__remove" onClick={onRemove}>
            Remove
          </button>
        )}
      </div>

      <div className="sblock__row">
        <label className="gpost__field" data-field={`${group}-class`}>
          <span className="gpost__label">Class / level</span>
          <select className="gpost__select" name={`${group}-class`} defaultValue={defaultClass}>
            <option value="" disabled>
              Choose a class
            </option>
            {CLASS_GROUPS.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {CLASS_LEVELS.filter(g.match).map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </optgroup>
            ))}
            {ungrouped.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
          <FieldError message={messageFor(`${group}-class`)} />
        </label>

        <div className="gpost__field">
          <span className="gpost__label">Student is</span>
          <div className="gpost__chips">
            {STUDENT_GENDERS.filter((g) => g.id !== 'both').map((option, i) => (
              <label key={option.id} className="gpost__chip">
                <input
                  type="radio"
                  name={`${group}-gender`}
                  value={option.id}
                  className="gpost__input"
                  defaultChecked={i === 0}
                />
                {option.label}
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="gpost__field">
        <span className="gpost__label">Medium / curriculum</span>
        <div className="gpost__chips">
          {CURRICULA.map((curriculum, i) => (
            <label key={curriculum.id} className="gpost__chip">
              <input
                type="radio"
                name={`${group}-curriculum`}
                value={curriculum.id}
                className="gpost__input"
                defaultChecked={i === 0}
              />
              <span
                className="gpost__dot"
                style={{ background: curriculum.color }}
                aria-hidden="true"
              />
              {curriculum.label}
            </label>
          ))}
        </div>
      </div>

      <div className="gpost__field" data-field={`${group}-subjects`}>
        <span className="gpost__label">Subjects</span>
        <SubjectPicker initial={initialSubjects} name={`${group}-subjects`} />
        <FieldError message={messageFor(`${group}-subjects`)} />
      </div>
    </div>
  )
}
