import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Lock } from '@/shared/components/Icon/Icon'
import PageHeader from '@/shared/components/ui/PageHeader'
import Stepper from '@/shared/components/ui/Stepper'
import StudentBlock from './components/StudentBlock'
import DraftPreview from './components/DraftPreview'
import type { Draft } from './components/DraftPreview'
import DayPicker from '@/shared/components/DayPicker/DayPicker'
import { DURATION_OPTIONS, GENDER_OPTIONS } from '@/shared/data/guardian'
import { AREAS, CURRICULA, TIMES } from '@/shared/data/tuitions'
import SkeletonCards from '@/shared/components/ui/Skeleton'
import FieldError from '@/shared/components/form/FieldError'
import MoneyInput from '@/shared/components/form/MoneyInput'
import PhoneInput from '@/shared/components/form/PhoneInput'
import { isValidPhone, phoneDigits, PHONE_PROBLEM } from '@/shared/components/form/phone'
import { parseTaka } from '@/shared/components/form/money'
import { useFieldProblem } from '@/shared/components/form/useFieldProblem'
import type { FieldProblem } from '@/shared/components/form/useFieldProblem'
import { useToast } from '@/shared/chrome/useToast'
import { api, ApiError } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { dayLabels, durationLabel } from '@/shared/api/adapt'
import type {
  ApiGuardianProfile,
  ApiStudentGender,
  ApiStudentIn,
  ApiTuition,
  ApiTuitionCreate,
  ApiWeekday,
} from '@/shared/api/types'
import type { CurriculumId, GenderPref, TimeOfDay } from '@/shared/types'
import './PostTuition.css'

const INITIAL_SUBJECTS = ['Physics', 'Higher Math']

/** The four steps, in order. The labels double as the progress indicator. */
const STEPS = ['Students', 'Where', 'When', 'Budget'] as const

/** "Bangla Medium" is the label the guardian picks; the API stores "Bangla". */
function mediumOf(curriculum: CurriculumId): string {
  const label = CURRICULA.find((c) => c.id === curriculum)?.label ?? 'Bangla'
  return label.replace(/ Medium$/, '')
}

const EMPTY_DRAFT: Draft = {
  classes: [],
  subjects: [],
  area: '',
  days: [],
  duration: '',
  time: '',
  budget: '',
  tutorPref: '',
  note: '',
}

/**
 * Four steps rather than one long page.
 *
 * Every step stays mounted and is only hidden, so FormData still sees the whole
 * form on submit and moving back and forth never drops an answer. That is also
 * why nothing carries `required`: a hidden required field makes the browser
 * refuse to submit with an error it cannot show you. Validation is per step
 * instead, and only checks what the API itself enforces.
 */
export default function PostTuition() {
  const navigate = useNavigate()
  const toast = useToast()
  const [studentIds, setStudentIds] = useState([1])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)
  // Which way the last move went, so the next step slides in from that side.
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const formRef = useRef<HTMLFormElement>(null)
  // Problems with a field are shown at the field; `error` is left for what
  // the server says, which belongs to no field in particular.
  const fields = useFieldProblem(formRef)
  // Anything typed, so leaving the tab asks first.
  const [dirty, setDirty] = useState(false)
  const [noteLength, setNoteLength] = useState(0)

  // Seeds the area, address and contact number, which a guardian posting their
  // second tuition should not have to type again. The form waits for this to
  // settle so the defaults are right on first paint.
  const loadProfile = useCallback(
    (signal: AbortSignal) => api<ApiGuardianProfile>('/profiles/guardian', { signal }),
    [],
  )
  const profile = useAsync(loadProfile, { key: 'profile:guardian' })

  function addStudent() {
    setStudentIds((ids) => [...ids, Math.max(...ids) + 1])
  }

  function removeStudent(id: number) {
    setStudentIds((ids) => ids.filter((x) => x !== id))
  }

  const readStudents = useCallback(
    (form: FormData): ApiStudentIn[] =>
      studentIds.map((id) => {
        const group = `student-${id}`
        const curriculum = (form.get(`${group}-curriculum`) as CurriculumId | null) ?? 'bangla'
        return {
          class_label: String(form.get(`${group}-class`) ?? '').trim(),
          curriculum,
          medium: mediumOf(curriculum),
          gender: (form.get(`${group}-gender`) as ApiStudentGender | null) ?? 'boy',
          subjects: form.getAll(`${group}-subjects`).map(String),
        }
      }),
    [studentIds],
  )

  /**
   * Read the whole form into the preview.
   *
   * The form is uncontrolled — see the note above — so there is no state to
   * render the preview from. It is read back instead, a frame after anything
   * happens inside the form: the frame lets a subject chip added on Enter or
   * a student removed on click reach the DOM before it is read.
   */
  const syncDraft = useCallback(() => {
    requestAnimationFrame(() => {
      const form = formRef.current
      if (!form) return
      const data = new FormData(form)
      const students = readStudents(data)
      const timeId = String(data.get('time') ?? '')
      const genderId = String(data.get('gender') ?? 'any')
      setDraft({
        classes: students.map((s) => s.class_label),
        subjects: [...new Set(students.flatMap((s) => s.subjects))],
        area: String(data.get('area') ?? '').trim(),
        days: dayLabels(data.getAll('days').map(String) as ApiWeekday[]),
        duration: durationLabel(Number(data.get('duration') ?? 1.5)),
        time: TIMES.find((t) => t.id === timeId)?.label ?? 'Evening',
        budget: String(data.get('budget') ?? '').trim(),
        tutorPref: GENDER_OPTIONS.find((g) => g.id === genderId)?.label ?? 'No preference',
        note: String(data.get('note') ?? '').trim(),
      })
    })
  }, [readStudents])

  // The form's defaults are a draft too, so the preview starts filled in.
  useEffect(() => {
    if (!profile.loading) syncDraft()
  }, [profile.loading, syncDraft])

  // A half-written post is several minutes of work. Reloading or closing the
  // tab asks first; it stops asking once the post has gone.
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  /**
   * What must be true before leaving `index`, and which field it is about.
   * Only what the API itself enforces, so the form never blocks on something
   * the server would have accepted.
   */
  function problemWith(index: number): FieldProblem | null {
    const form = formRef.current
    if (!form) return null
    const data = new FormData(form)

    if (index === 0) {
      const students = readStudents(data)
      for (const [i, s] of students.entries()) {
        const group = `student-${studentIds[i]}`
        const who = students.length > 1 ? `student ${i + 1}` : 'the student'
        if (!s.class_label) {
          return { field: `${group}-class`, message: `Choose a class for ${who}.` }
        }
        if (s.subjects.length === 0) {
          return {
            field: `${group}-subjects`,
            message: `Add at least one subject for ${who}.`,
          }
        }
      }
    }
    if (index === 1) {
      if (!String(data.get('area') ?? '').trim()) {
        return { field: 'area', message: 'Enter the area this tuition is in.' }
      }
      if (String(data.get('address') ?? '').trim().length < 3) {
        return {
          field: 'address',
          message: 'Enter the full address, so tutors can judge the commute.',
        }
      }
    }
    if (index === 2 && data.getAll('days').length === 0) {
      return { field: 'days', message: 'Pick at least one day of the week.' }
    }
    if (index === 3) {
      if (parseTaka(String(data.get('budget') ?? '')) < 500) {
        return { field: 'budget', message: 'Enter a monthly budget of at least ৳500.' }
      }
      if (!isValidPhone(String(data.get('contact_phone') ?? ''))) {
        return { field: 'contact_phone', message: PHONE_PROBLEM }
      }
    }
    return null
  }

  function goTo(next: number) {
    // Moving forward has to clear every step in between, so jumping via the
    // progress bar cannot skip a requirement.
    if (next > step) {
      for (let i = step; i < next; i += 1) {
        const problem = problemWith(i)
        if (problem) {
          if (i !== step) setDirection('back')
          setStep(i)
          fields.show(problem)
          return
        }
      }
    }
    fields.clear()
    setError(null)
    setDirection(next < step ? 'back' : 'forward')
    setStep(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    // Re-check everything, not just the last step: a guardian can reach the
    // end and then go back and empty a field.
    for (let i = 0; i < STEPS.length; i += 1) {
      const problem = problemWith(i)
      if (problem) {
        setStep(i)
        fields.show(problem)
        return
      }
    }

    const form = new FormData(event.currentTarget)
    const note = String(form.get('note') ?? '').trim()
    const body: ApiTuitionCreate = {
      area: String(form.get('area') ?? '').trim(),
      address: String(form.get('address') ?? '').trim(),
      students: readStudents(form),
      days: form.getAll('days').map(String) as ApiWeekday[],
      duration_hours: Number(form.get('duration') ?? 1.5),
      time_of_day: (form.get('time') as TimeOfDay | null) ?? 'evening',
      budget: parseTaka(String(form.get('budget') ?? '')),
      contact_phone: phoneDigits(String(form.get('contact_phone') ?? '')),
      gender_pref: (form.get('gender') as GenderPref | null) ?? 'any',
      note: note || null,
    }

    setError(null)
    setBusy(true)
    try {
      const post = await api<ApiTuition>('/tuitions', { method: 'POST', body })
      setDirty(false)
      toast('Your tuition is live — tutors nearby can bid now')
      navigate(`/guardian/bids/${post.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server')
    } finally {
      setBusy(false)
    }
  }

  if (profile.loading) {
    return (
      <main className="page gpost">
        <PageHeader title="Post a tuition" />
        <SkeletonCards count={1} />
      </main>
    )
  }

  const saved = profile.data
  const last = step === STEPS.length - 1

  return (
    <main className="page gpost">
      <PageHeader
        title="Post a tuition"
        back={{ to: '/guardian/tuitions', label: 'All tuitions' }}
      />

      <div className="gpost__layout">
        <div className="gpost__main">
          <Stepper steps={STEPS} current={step} onGo={goTo} label="Posting steps" />

          <form
            className={`gpost__card is-${direction}`}
            onSubmit={submit}
            onInput={(e) => {
              syncDraft()
              fields.onEdit(e)
              setDirty(true)
            }}
            onClick={(e) => {
              syncDraft()
              // A subject chip added or removed is an edit with no input event.
              if ((e.target as HTMLElement).closest('button')) fields.onEdit(e)
            }}
            onKeyUp={syncDraft}
            ref={formRef}
            onKeyDown={(e) => {
              // A form with one submit button submits on Enter from any text field,
              // which across four steps would post from step one. Enter advances
              // instead, until the last step.
              //
              // `defaultPrevented` is what keeps the subject picker working: it
              // takes Enter to add a chip and calls preventDefault, but the event
              // still bubbles here, so without this the chip would be added *and*
              // the step advanced.
              const target = e.target as HTMLElement
              if (
                e.key === 'Enter' &&
                !e.defaultPrevented &&
                !last &&
                target.tagName !== 'TEXTAREA' &&
                target.tagName !== 'BUTTON'
              ) {
                e.preventDefault()
                goTo(step + 1)
              }
            }}
          >
            {/* ---------- 1. students ---------- */}
            <fieldset className="gpost__group" hidden={step !== 0}>
              <legend className="gpost__legend">
                Who needs the tutor
                <span className="gpost__legendOf">Step 1 of 4</span>
              </legend>

              <div className="gpost__students">
                {studentIds.map((id, index) => (
                  <StudentBlock
                    key={id}
                    groupId={id}
                    index={index + 1}
                    canRemove={studentIds.length > 1}
                    onRemove={() => removeStudent(id)}
                    defaultClass={index === 0 ? 'Class 9' : ''}
                    initialSubjects={index === 0 ? INITIAL_SUBJECTS : []}
                    messageFor={fields.messageFor}
                  />
                ))}
              </div>

              <button type="button" className="gpost__addStudent" onClick={addStudent}>
                + Add another student
              </button>
            </fieldset>

            {/* ---------- 2. where ---------- */}
            <fieldset className="gpost__group" hidden={step !== 1}>
              <legend className="gpost__legend">
                Where the tutor comes
                <span className="gpost__legendOf">Step 2 of 4</span>
              </legend>

              <label className="gpost__field" data-field="area">
                <span className="gpost__label">Area</span>
                <input
                  className="gpost__combo"
                  name="area"
                  list="area-options"
                  defaultValue={saved?.area ?? ''}
                  placeholder="Start typing your area"
                />
                <datalist id="area-options">
                  {AREAS.map((area) => (
                    <option key={area} value={area} />
                  ))}
                </datalist>
                <FieldError message={fields.messageFor('area')} />
              </label>

              <label className="gpost__field" data-field="address">
                <span className="gpost__label">Full address</span>
                <input
                  className="gpost__combo"
                  name="address"
                  type="text"
                  defaultValue={saved?.default_address ?? ''}
                  placeholder="House / road / floor and a nearby landmark"
                  autoComplete="street-address"
                />
                <FieldError message={fields.messageFor('address')} />
                <span className="field__hint">A landmark helps tutors judge the commute.</span>
              </label>
            </fieldset>

            {/* ---------- 3. when ---------- */}
            <fieldset className="gpost__group" hidden={step !== 2}>
              <legend className="gpost__legend">
                When the classes are
                <span className="gpost__legendOf">Step 3 of 4</span>
              </legend>

              <div className="gpost__field" data-field="days">
                <span className="gpost__label">Days of the week</span>
                <DayPicker defaultDays={['sat', 'mon', 'wed']} />
                <FieldError message={fields.messageFor('days')} />
              </div>

              <div className="gpost__row">
                <div className="gpost__field">
                  <span className="gpost__label">Length of each class</span>
                  <div className="gpost__chips">
                    {DURATION_OPTIONS.map((duration, index) => (
                      <label key={duration} className="gpost__chip">
                        <input
                          type="radio"
                          name="duration"
                          value={duration.replace('h', '')}
                          className="gpost__input"
                          defaultChecked={index === 1}
                        />
                        {duration}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="gpost__field">
                  <span className="gpost__label">Preferred time</span>
                  <div className="gpost__chips">
                    {TIMES.map((time, index) => (
                      <label key={time.id} className="gpost__chip">
                        <input
                          type="radio"
                          name="time"
                          value={time.id}
                          className="gpost__input"
                          defaultChecked={index === 2}
                        />
                        {time.label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </fieldset>

            {/* ---------- 4. budget and contact ---------- */}
            <fieldset className="gpost__group" hidden={step !== 3}>
              <legend className="gpost__legend">
                Budget and contact
                <span className="gpost__legendOf">Step 4 of 4</span>
              </legend>

              <div className="gpost__row">
                <label className="gpost__field" data-field="budget">
                  <span className="gpost__label">Monthly budget</span>
                  <MoneyInput name="budget" defaultValue={5000} />
                  <FieldError message={fields.messageFor('budget')} />
                  <span className="field__hint">Tutors can bid above or below this.</span>
                </label>

                <div className="gpost__field">
                  <span className="gpost__label">Tutor preference</span>
                  <div className="gpost__chips">
                    {GENDER_OPTIONS.map((option, index) => (
                      <label key={option.id} className="gpost__chip">
                        <input
                          type="radio"
                          name="gender"
                          value={option.id}
                          className="gpost__input"
                          defaultChecked={index === 0}
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="gpost__field" data-field="contact_phone">
                <span className="gpost__label">Your mobile number</span>
                <PhoneInput
                  name="contact_phone"
                  defaultValue={saved?.phone}
                  error={fields.messageFor('contact_phone')}
                />
                <span className="field__hint">
                  Shared with the one tutor whose bid you accept, and nobody else.
                </span>
              </div>

              <label className="gpost__field">
                <span className="gpost__label">Anything else tutors should know?</span>
                <textarea
                  className="gpost__textarea"
                  name="note"
                  rows={3}
                  maxLength={300}
                  placeholder="Exam dates, the student's weak areas, preferred start date…"
                  onInput={(e) => setNoteLength(e.currentTarget.value.length)}
                />
                <span className="gpost__counter" aria-live="polite">
                  {noteLength}/300
                </span>
              </label>
            </fieldset>

            {/* The whole post, once, before it goes live. Beside the form on a
                wide screen; here on a phone, where there is no beside. */}
            {last && (
              <div className="gpost__review">
                <DraftPreview draft={draft} compact />
              </div>
            )}

            {error && (
              <p className="gpost__error" role="alert">
                {error}
              </p>
            )}

            <div className="gpost__foot sticky-foot">
              {last ? (
                <p className="gpost__privacy sticky-foot__note">
                  <Lock /> Your number stays hidden until you accept a bid.
                </p>
              ) : (
                <span className="gpost__privacy sticky-foot__note" />
              )}

              <div className="gpost__actions">
                {step === 0 ? (
                  <Link className="btn btn--ghost" to="/guardian/tuitions">
                    Cancel
                  </Link>
                ) : (
                  <button type="button" className="btn btn--ghost" onClick={() => goTo(step - 1)}>
                    <ArrowLeft />
                    Back
                  </button>
                )}

                {last ? (
                  <button className="btn btn--accent" type="submit" disabled={busy}>
                    {busy ? 'Posting…' : 'Post tuition'}
                  </button>
                ) : (
                  <button type="button" className="btn btn--primary" onClick={() => goTo(step + 1)}>
                    {/* Names where Next goes, so it is a step and not a leap. */}
                    <span>
                      Next<span className="gpost__nextTo">: {STEPS[step + 1]}</span>
                    </span>
                    <ArrowRight />
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>

        <aside className="gpost__aside">
          <DraftPreview draft={draft} />
        </aside>
      </div>
    </main>
  )
}
