import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Lock } from '@/shared/components/Icon/Icon'
import SkeletonCards from '@/shared/components/ui/Skeleton'
import FieldError from '@/shared/components/form/FieldError'
import PhoneInput from '@/shared/components/form/PhoneInput'
import { isValidPhone, phoneDigits, PHONE_PROBLEM } from '@/shared/components/form/phone'
import { useFieldProblem } from '@/shared/components/form/useFieldProblem'
import type { FieldProblem } from '@/shared/components/form/useFieldProblem'
import { AREAS } from '@/shared/data/tuitions'
import { api, ApiError } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { useAuth } from '@/shared/auth/AuthProvider'
import { useToast } from '@/shared/chrome/useToast'
import type { ApiGuardianProfile } from '@/shared/api/types'
import './Settings.css'

const LANGUAGES = ['Bangla', 'English', 'Either']

/** Loose on purpose: catch "gmail.com" and "me@", not argue with real addresses. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The guardian's counterpart to the tutor's teaching-profile editor. */
export default function Settings() {
  const navigate = useNavigate()
  const toast = useToast()
  const { refresh } = useAuth()

  // The same key the profile page and the post form read, so a save shows up
  // in both without either refetching first.
  const load = useCallback(
    (signal: AbortSignal) => api<ApiGuardianProfile>('/profiles/guardian', { signal }),
    [],
  )
  const { data, loading, error: loadError, mutate } = useAsync(load, { key: 'profile:guardian' })

  const formRef = useRef<HTMLFormElement>(null)
  const fields = useFieldProblem(formRef)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Save stays quiet until there is something to save, so pressing it is
  // never a question of whether anything changed.
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function problemIn(form: FormData): FieldProblem | null {
    if (String(form.get('full_name') ?? '').trim().length < 2) {
      return { field: 'full_name', message: 'Enter your full name.' }
    }
    const phone = String(form.get('phone') ?? '').trim()
    if (phone && !isValidPhone(phone)) return { field: 'phone', message: PHONE_PROBLEM }
    const email = String(form.get('email') ?? '').trim()
    if (email && !EMAIL.test(email)) {
      return { field: 'email', message: 'That email does not look complete — check for the @ and the domain.' }
    }
    return null
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    const problem = problemIn(form)
    if (problem) {
      fields.show(problem)
      return
    }

    const phone = String(form.get('phone') ?? '').trim()
    const email = String(form.get('email') ?? '').trim()
    const address = String(form.get('default_address') ?? '').trim()

    setError(null)
    setBusy(true)
    try {
      const saved = await api<ApiGuardianProfile>('/profiles/guardian', {
        method: 'PUT',
        body: {
          full_name: String(form.get('full_name') ?? '').trim(),
          phone: phone ? phoneDigits(phone) : null,
          email: email || null,
          area: String(form.get('area') ?? '').trim() || null,
          default_address: address || null,
          preferred_language: String(form.get('language') ?? 'Bangla'),
        },
      })
      mutate(saved)
      // the top bar shows the name, so the session copy has to catch up
      await refresh()
      setDirty(false)
      toast('Settings saved')
      navigate('/guardian/profile', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <main className="gset">
        <SkeletonCards count={1} />
      </main>
    )
  }

  if (loadError || !data) {
    return (
      <main className="gset">
        <p className="gset__error" role="alert">
          {loadError ?? 'Could not load your settings.'}
        </p>
      </main>
    )
  }

  return (
    <main className="gset">
      <Link className="gset__back" to="/guardian/profile">
        <ArrowLeft className="gset__backIcon" /> Back to profile
      </Link>

      <header className="gset__head">
        <h1 className="gset__title">Account settings</h1>
      </header>

      <form
        className="gset__card"
        onSubmit={submit}
        ref={formRef}
        onInput={(e) => {
          fields.onEdit(e)
          setDirty(true)
        }}
      >
        <fieldset className="gset__group">
          <legend className="gset__legend">
            <span className="gset__step">1</span> Your details
          </legend>

          <div className="gset__row">
            <label className="gset__field" data-field="full_name">
              <span className="gset__label">Full name</span>
              <input
                className="gset__input"
                type="text"
                name="full_name"
                autoComplete="name"
                defaultValue={data.full_name}
              />
              <FieldError message={fields.messageFor('full_name')} />
            </label>

            <div className="gset__field" data-field="phone">
              <span className="gset__label">Mobile number</span>
              <PhoneInput
                name="phone"
                defaultValue={data.phone}
                optional
                error={fields.messageFor('phone')}
              />
              <p className="gset__below">Given to the tutor whose bid you accept.</p>
            </div>
          </div>

          <div className="gset__row">
            <label className="gset__field" data-field="email">
              <span className="gset__label">Email</span>
              <input
                className="gset__input"
                type="email"
                inputMode="email"
                autoComplete="email"
                name="email"
                defaultValue={data.email ?? ''}
                placeholder="you@example.com"
              />
              <FieldError message={fields.messageFor('email')} />
            </label>

            <label className="gset__field">
              <span className="gset__label">Area</span>
              <input
                className="gset__input"
                name="area"
                list="settings-areas"
                defaultValue={data.area ?? ''}
                placeholder="Start typing your area"
              />
              <datalist id="settings-areas">
                {AREAS.map((area) => (
                  <option key={area} value={area} />
                ))}
              </datalist>
            </label>
          </div>

          <label className="gset__field">
            <span className="gset__label">
              Default address{' '}
              <span className="gset__hint">pre-filled when you post a tuition</span>
            </span>
            <input
              className="gset__input"
              type="text"
              name="default_address"
              autoComplete="street-address"
              defaultValue={data.default_address ?? ''}
              placeholder="House / road / floor and a nearby landmark"
            />
          </label>
        </fieldset>

        <div className="gset__rule" aria-hidden="true" />

        <fieldset className="gset__group">
          <legend className="gset__legend">
            <span className="gset__step">2</span> Preferences
          </legend>

          <div className="gset__field">
            <span className="gset__label">Language you prefer tutors to teach in</span>
            <div className="gset__chips">
              {LANGUAGES.map((language) => (
                <label key={language} className="gset__chip">
                  <input
                    type="radio"
                    name="language"
                    value={language}
                    className="gset__hidden"
                    defaultChecked={(data.preferred_language ?? 'Bangla') === language}
                  />
                  {language}
                </label>
              ))}
            </div>
          </div>
        </fieldset>

        {error && (
          <p className="gset__error" role="alert">
            {error}
          </p>
        )}

        <div className="gset__foot sticky-foot">
          <p className="gset__privacy sticky-foot__note">
            <Lock className="gset__lock" /> Your number is shared only with a tutor whose bid you
            accept.
          </p>
          <div className="gset__actions">
            <Link className="gset__cancel" to="/guardian/profile">
              {dirty ? 'Discard' : 'Cancel'}
            </Link>
            <button className="gset__submit" type="submit" disabled={busy || !dirty}>
              {busy ? 'Saving…' : dirty ? 'Save changes' : 'No changes'}
            </button>
          </div>
        </div>
      </form>
    </main>
  )
}
