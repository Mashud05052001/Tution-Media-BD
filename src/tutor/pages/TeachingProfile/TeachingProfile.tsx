import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Lock } from '@/shared/components/Icon/Icon'
import DayPicker from '@/shared/components/DayPicker/DayPicker'
import SubjectPicker from '@/shared/components/SubjectPicker/SubjectPicker'
import PageHeader from '@/shared/components/ui/PageHeader'
import Stepper from '@/shared/components/ui/Stepper'
import SkeletonCards from '@/shared/components/ui/Skeleton'
import FieldError from '@/shared/components/form/FieldError'
import MoneyInput from '@/shared/components/form/MoneyInput'
import PhoneInput from '@/shared/components/form/PhoneInput'
import { isValidPhone, phoneDigits, PHONE_PROBLEM } from '@/shared/components/form/phone'
import { parseTaka } from '@/shared/components/form/money'
import { useFieldProblem } from '@/shared/components/form/useFieldProblem'
import type { FieldProblem } from '@/shared/components/form/useFieldProblem'
import { useToast } from '@/shared/chrome/useToast'
import {
  AREAS,
  CURRICULA,
  EXPERIENCE_OPTIONS,
  TIMES,
  TRAVEL_OPTIONS,
} from '@/shared/data/tuitions'
import { CLASS_LEVELS } from '@/shared/data/guardian'
import { api, ApiError } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import type { ApiTutorProfile, ApiWeekday } from '@/shared/api/types'
import type { CurriculumId, GenderPref, TimeOfDay } from '@/shared/types'
import './TeachingProfile.css'

/** "3-5 years" -> 3; "New to tutoring" -> 0. The API stores a single number. */
function yearsOf(option: string): number {
  const first = option.match(/\d+/)
  return first ? Number(first[0]) : 0
}

/** The inverse, for showing the saved number back in the select. */
function experienceOption(years: number | null): string {
  if (years == null) return EXPERIENCE_OPTIONS[0]
  const exact = EXPERIENCE_OPTIONS.find((o) => yearsOf(o) === years)
  if (exact) return exact
  // fall back to the highest band at or below the stored number
  return [...EXPERIENCE_OPTIONS].reverse().find((o) => yearsOf(o) <= years) ?? EXPERIENCE_OPTIONS[0]
}

/** "5 km" -> 5; "Anywhere in Sylhet" -> 50, which covers the whole city. */
function kmOf(option: string): number {
  const first = option.match(/\d+/)
  return first ? Number(first[0]) : 50
}

/**
 * The tutor's counterpart to the guardian's "Post a tuition" — instead of
 * describing a job, they describe what they can teach, where and when.
 *
 * Uncontrolled: the saved profile seeds every `defaultValue`/`defaultChecked`
 * and submit reads the fields back with FormData.
 */
/** The four steps, in order. The labels double as the progress indicator. */
const STEPS = ['About you', 'What you teach', 'Where and when', 'Your rate']

/** How many of a checkbox group are ticked, read straight off the form. */
function countOf(form: HTMLFormElement | null, name: string): number {
  return form ? new FormData(form).getAll(name).length : 0
}

export default function TeachingProfile() {
  const navigate = useNavigate()
  const toast = useToast()
  const load = useCallback(
    (signal: AbortSignal) => api<ApiTutorProfile>('/profiles/tutor', { signal }),
    [],
  )
  const profile = useAsync(load, { key: 'profile:tutor' })
  const { data, loading, error: loadError } = profile

  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [dirty, setDirty] = useState(false)
  // Live counts for the two long chip lists, so "3 selected" is visible
  // without scrolling back through twenty areas to check.
  const [picked, setPicked] = useState({ classes: 0, areas: 0 })
  const [bioLength, setBioLength] = useState(0)

  // Every step stays mounted and is only hidden, so FormData still sees the
  // whole form on submit and moving back and forth never drops an answer.
  // That is also why validation is per step rather than all at the end.
  const formRef = useRef<HTMLFormElement>(null)
  const fields = useFieldProblem(formRef)

  const recount = useCallback(() => {
    const form = formRef.current
    setPicked({ classes: countOf(form, 'classes'), areas: countOf(form, 'areas') })
  }, [])

  // Seeded once the saved profile has filled the form.
  useEffect(() => {
    if (!data) return
    const frame = requestAnimationFrame(() => {
      recount()
      setBioLength(data.bio?.length ?? 0)
    })
    return () => cancelAnimationFrame(frame)
  }, [data, recount])

  // A half-edited profile is worth a question before the tab closes.
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  /** Tick or untick every box in a group; twenty areas one tap at a time is a chore. */
  function setAll(name: string, checked: boolean) {
    formRef.current
      ?.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][name="${name}"]`)
      .forEach((box) => {
        box.checked = checked
      })
    recount()
    setDirty(true)
    if (checked) fields.clear()
  }

  /**
   * What must be true before leaving `index`, and which field it is about.
   *
   * Only rules the API itself enforces, plus a phone number that could
   * actually be dialled, so the wizard never blocks on something the server
   * would have accepted.
   *
   * The name used to be a `required` input instead. On a hidden step that is
   * worse than no check at all: a tutor who cleared it and pressed Save on
   * step four got nothing — the browser refused to submit and had no visible
   * field to say why on.
   */
  function problemWith(index: number): FieldProblem | null {
    const form = formRef.current
    if (!form) return null
    const data = new FormData(form)
    if (index === 0) {
      if (String(data.get('full_name') ?? '').trim().length < 2) {
        return { field: 'full_name', message: 'Enter your full name.' }
      }
      const phone = String(data.get('phone') ?? '').trim()
      if (phone && !isValidPhone(phone)) return { field: 'phone', message: PHONE_PROBLEM }
    }
    if (index === 1 && data.getAll('subjects').length === 0) {
      return { field: 'subjects', message: 'Add at least one subject you can teach.' }
    }
    if (index === 2 && data.getAll('areas').length === 0) {
      return { field: 'areas', message: 'Pick at least one area you can travel to.' }
    }
    if (index === 3) {
      const from = parseTaka(String(data.get('rate_from') ?? ''))
      const to = parseTaka(String(data.get('rate_to') ?? ''))
      if (from && to && to < from) {
        return { field: 'rate', message: 'The top of your range must be at least the bottom.' }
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
    // A new step starts at its own beginning rather than wherever the last one
    // was scrolled to.
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Every step, not only the last: a tutor can reach the end and then go
    // back and empty something.
    for (let i = 0; i < STEPS.length; i += 1) {
      const problem = problemWith(i)
      if (problem) {
        setDirection('back')
        setStep(i)
        fields.show(problem)
        return
      }
    }

    const form = new FormData(event.currentTarget)
    const subjects = form.getAll('subjects').map(String)
    const areas = form.getAll('areas').map(String)
    const rateFrom = parseTaka(String(form.get('rate_from') ?? ''))
    const rateTo = parseTaka(String(form.get('rate_to') ?? ''))
    const phone = String(form.get('phone') ?? '').trim()

    const body = {
      full_name: String(form.get('full_name') ?? '').trim(),
      phone: phone ? phoneDigits(phone) : null,
      institution: String(form.get('institution') ?? '').trim() || null,
      experience_years: yearsOf(String(form.get('experience') ?? '')),
      bio: String(form.get('bio') ?? '').trim() || null,
      gender: (form.get('gender') as GenderPref | null) ?? null,
      rate_from: rateFrom || null,
      rate_to: rateTo || null,
      travel_km: kmOf(String(form.get('travel') ?? '')),
      free_days: form.getAll('free').map(String) as ApiWeekday[],
      times_of_day: form.getAll('times').map(String) as TimeOfDay[],
      classes: form.getAll('classes').map(String),
      curricula: form.getAll('curricula').map(String) as CurriculumId[],
      subjects,
      areas,
    }

    setError(null)
    setBusy(true)
    try {
      const saved = await api<ApiTutorProfile>('/profiles/tutor', { method: 'PUT', body })
      // Same cache key the board reads, so its chips reflect the edit without
      // another request.
      profile.mutate(saved)
      setDirty(false)
      toast('Teaching profile saved')
      navigate('/tutor/profile', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <main className="tset">
        <PageHeader title="Your teaching profile" back={{ to: '/tutor/profile', label: 'Profile' }} />
        <SkeletonCards count={1} />
      </main>
    )
  }

  if (loadError || !data) {
    return (
      <main className="tset">
        <p className="tset__error" role="alert">
          {loadError ?? 'Could not load your profile.'}
        </p>
      </main>
    )
  }

  return (
    <main className="tset">
      {/* The same header every other screen starts with; this one had its
          own back link and title at their own sizes. */}
      <PageHeader title="Your teaching profile" back={{ to: '/tutor/profile', label: 'Profile' }} />

      {/* Progress doubles as navigation: a step already cleared can be jumped
          back to, and going forward re-checks everything in between. Shared
          with the guardian's post form, which this one had drifted from. */}
      <Stepper steps={STEPS} current={step} onGo={goTo} label="Profile steps" />

      <form
        className={`tset__card is-${direction}`}
        onSubmit={submit}
        ref={formRef}
        onInput={(e) => {
          fields.onEdit(e)
          setDirty(true)
          recount()
        }}
        onClick={(e) => {
          // A subject chip added or removed is an edit with no input event.
          if ((e.target as HTMLElement).closest('button')) fields.onEdit(e)
        }}
        onKeyDown={(e) => {
          // A form with one submit button submits on Enter from any text
          // field. Across four steps that would save from step one, so Enter
          // advances instead until the last step. Textareas keep Enter for
          // newlines, and buttons keep it for activation.
          // `defaultPrevented` keeps the subject picker working: it takes
          // Enter to add a chip and calls preventDefault, but the event still
          // bubbles here, so without this the chip would be added *and* the
          // step advanced.
          const target = e.target as HTMLElement
          if (
            e.key === 'Enter' &&
            !e.defaultPrevented &&
            step < STEPS.length - 1 &&
            target.tagName !== 'TEXTAREA' &&
            target.tagName !== 'BUTTON'
          ) {
            e.preventDefault()
            goTo(step + 1)
          }
        }}
      >
        {/* ---------- 1 ---------- */}
        <fieldset className="tset__group" hidden={step !== 0}>
          <legend className="tset__legend">
            About you
            <span className="tset__legendOf">Step 1 of 4</span>
          </legend>

          <div className="tset__row">
            <label className="tset__field" data-field="full_name">
              <span className="tset__label">Full name</span>
              <input
                className="tset__input"
                type="text"
                name="full_name"
                autoComplete="name"
                defaultValue={data.full_name}
              />
              <FieldError message={fields.messageFor('full_name')} />
            </label>

            <div className="tset__field" data-field="phone">
              <span className="tset__label">
                Mobile number <span className="tset__hint">given to a guardian who hires you</span>
              </span>
              <PhoneInput
                name="phone"
                defaultValue={data.phone}
                optional
                error={fields.messageFor('phone')}
              />
            </div>
          </div>

          <div className="tset__row">
            <label className="tset__field">
              <span className="tset__label">Institution and department</span>
              <input
                className="tset__input"
                type="text"
                name="institution"
                defaultValue={data.institution ?? ''}
                placeholder="e.g. BUET — EEE, 3rd year"
              />
            </label>
          </div>

          <div className="tset__row">
            <div className="tset__field">
              <span className="tset__label">Years of experience</span>
              <select
                className="tset__input"
                name="experience"
                defaultValue={experienceOption(data.experience_years)}
              >
                {EXPERIENCE_OPTIONS.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </div>

            <div className="tset__field">
              <span className="tset__label">
                You are{' '}
              </span>
              <div className="tset__chips">
                {(['male', 'female'] as const).map((value) => (
                  <label key={value} className="tset__chip">
                    <input
                      type="radio"
                      name="gender"
                      value={value}
                      className="tset__hidden"
                      defaultChecked={(data.gender ?? 'male') === value}
                    />
                    {value === 'male' ? 'Male' : 'Female'}
                  </label>
                ))}
              </div>
            </div>
          </div>

          <label className="tset__field">
            <span className="tset__label">
              About you <span className="tset__hint">guardians read this before hiring</span>
            </span>
            <textarea
              className="tset__input tset__textarea"
              name="bio"
              rows={3}
              maxLength={300}
              defaultValue={data.bio ?? ''}
              placeholder="How you teach, results you are proud of, what students say about you."
              onInput={(e) => setBioLength(e.currentTarget.value.length)}
            />
            <span className="tset__counter">{bioLength}/300</span>
          </label>
        </fieldset>

        {/* ---------- 2 ---------- */}
        <fieldset className="tset__group" hidden={step !== 1}>
          <legend className="tset__legend">
            What you teach
            <span className="tset__legendOf">Step 2 of 4</span>
          </legend>

          <div className="tset__field">
            <span className="tset__label tset__label--split">
              Classes and levels
              <span className="tset__picked">
                {picked.classes > 0 ? `${picked.classes} selected` : 'None yet'}
              </span>
            </span>
            <div className="tset__chips">
              {CLASS_LEVELS.map((level) => (
                <label key={level} className="tset__chip">
                  <input
                    type="checkbox"
                    name="classes"
                    value={level}
                    className="tset__hidden"
                    defaultChecked={data.classes.includes(level)}
                  />
                  {level}
                </label>
              ))}
            </div>
          </div>

          <div className="tset__field">
            <span className="tset__label">Curricula</span>
            <div className="tset__chips">
              {CURRICULA.map((curriculum) => (
                <label key={curriculum.id} className="tset__chip">
                  <input
                    type="checkbox"
                    name="curricula"
                    value={curriculum.id}
                    className="tset__hidden"
                    defaultChecked={data.curricula.includes(curriculum.id)}
                  />
                  <span
                    className="tset__dot"
                    style={{ background: curriculum.color }}
                    aria-hidden="true"
                  />
                  {curriculum.label}
                </label>
              ))}
            </div>
          </div>

          <div className="tset__field" data-field="subjects">
            <span className="tset__label">Subjects</span>
            <SubjectPicker initial={data.subjects} />
            <FieldError message={fields.messageFor('subjects')} />
          </div>
        </fieldset>

        {/* ---------- 3 ---------- */}
        <fieldset className="tset__group" hidden={step !== 2}>
          <legend className="tset__legend">
            Where and when
            <span className="tset__legendOf">Step 3 of 4</span>
          </legend>

          <div className="tset__field" data-field="areas">
            <span className="tset__label tset__label--split">
              Areas you can travel to
              <span className="tset__bulk">
                <span className="tset__picked">
                  {picked.areas > 0 ? `${picked.areas} selected` : 'None yet'}
                </span>
                {picked.areas < AREAS.length ? (
                  <button type="button" className="tset__bulkBtn" onClick={() => setAll('areas', true)}>
                    Select all
                  </button>
                ) : (
                  <button type="button" className="tset__bulkBtn" onClick={() => setAll('areas', false)}>
                    Clear
                  </button>
                )}
              </span>
            </span>
            <div className="tset__chips">
              {AREAS.map((area) => (
                <label key={area} className="tset__chip">
                  <input
                    type="checkbox"
                    name="areas"
                    value={area}
                    className="tset__hidden"
                    defaultChecked={data.areas.includes(area)}
                  />
                  {area}
                </label>
              ))}
            </div>
            <FieldError message={fields.messageFor('areas')} />
          </div>

          <div className="tset__field">
            <span className="tset__label">
              Days you are free
            </span>
            <DayPicker defaultDays={data.free_days} name="free" />
          </div>

          <div className="tset__row">
            <div className="tset__field">
              <span className="tset__label">Times of day</span>
              <div className="tset__chips">
                {TIMES.map((time) => (
                  <label key={time.id} className="tset__chip">
                    <input
                      type="checkbox"
                      name="times"
                      value={time.id}
                      className="tset__hidden"
                      defaultChecked={data.times_of_day.includes(time.id)}
                    />
                    {time.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="tset__field">
              <span className="tset__label">Willing to travel</span>
              <div className="tset__chips">
                {TRAVEL_OPTIONS.map((option) => (
                  <label key={option} className="tset__chip">
                    <input
                      type="radio"
                      name="travel"
                      value={option}
                      className="tset__hidden"
                      defaultChecked={kmOf(option) === (data.travel_km ?? 5)}
                    />
                    {option}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </fieldset>

        {/* ---------- 4 ---------- */}
        <fieldset className="tset__group" hidden={step !== 3}>
          <legend className="tset__legend">
            Your rate
            <span className="tset__legendOf">Step 4 of 4</span>
          </legend>

          <div className="tset__field" data-field="rate">
            <span className="tset__label">
              Monthly rate you usually expect{' '}
              <span className="tset__hint">optional, shown to guardians as a guide</span>
            </span>
            <div className="tset__rate">
              <MoneyInput
                name="rate_from"
                size="md"
                perMonth={false}
                label="Lowest monthly rate"
                defaultValue={data.rate_from}
              />
              <span className="tset__rateTo">to</span>
              <MoneyInput
                name="rate_to"
                size="md"
                perMonth={false}
                label="Highest monthly rate"
                defaultValue={data.rate_to}
              />
            </div>
            <FieldError message={fields.messageFor('rate')} />
          </div>
        </fieldset>

        {error && (
          <p className="tset__error" role="alert">
            {error}
          </p>
        )}

        <div className="tset__foot sticky-foot">
          <p className="tset__privacy sticky-foot__note">
            <Lock className="tset__lock" /> Guardians see your profile, never your phone number,
            until they accept your bid.
          </p>
          <div className="tset__actions">
            {step === 0 ? (
              <Link className="btn btn--ghost btn--lg" to="/tutor/profile">
                Cancel
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn--ghost btn--lg"
                onClick={() => goTo(step - 1)}
                disabled={busy}
              >
                Back
              </button>
            )}

            {/* Only the last step submits. The others are type="button", so
                Enter in a text field advances instead of saving a half-filled
                profile from step one. */}
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                className="btn btn--primary btn--lg tset__next"
                onClick={() => goTo(step + 1)}
              >
                <span>
                  Next<span className="tset__nextTo">: {STEPS[step + 1]}</span>
                </span>
                <ArrowRight />
              </button>
            ) : (
              <button className="btn btn--primary btn--lg" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save profile'}
              </button>
            )}
          </div>
        </div>
      </form>
    </main>
  )
}
