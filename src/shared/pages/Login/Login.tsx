import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Landing from '@/shared/pages/Landing/Landing'
import { useAuth } from '@/shared/auth/AuthProvider'
import GoogleButton from '@/shared/auth/GoogleButton'
import { ApiError } from '@/shared/api/client'
import type { ApiRole } from '@/shared/api/types'
import { Check, Family, GraduationCap } from '@/shared/components/Icon/Icon'
import './Login.css'

const ROLES: {
  id: ApiRole
  Icon: (props: { className?: string }) => React.ReactElement
  title: string
  /** What this side of the app is for, in the words of someone choosing. */
  does: string
}[] = [
  { id: 'guardian', Icon: Family, title: 'Guardian', does: 'Post a tuition, compare bids' },
  { id: 'tutor', Icon: GraduationCap, title: 'Tutor', does: 'Find tuitions, place bids' },
]

/** Where each role lands once they are in. */
const HOME: Record<ApiRole, string> = {
  tutor: '/tutor/tuitions',
  guardian: '/guardian/tuitions',
}

/** A brand-new account starts on the task it signed up to do. */
const FIRST_STOP: Record<ApiRole, string> = {
  tutor: '/tutor/setup',
  guardian: '/guardian/post',
}

/**
 * The page a signed-out visitor was sent here from, if it is one of ours.
 * Only same-site paths are honoured, so `?next=` cannot bounce anyone to
 * another origin after they sign in.
 */
function safeNext(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null
  return raw
}

/** Three true things about the product, for the brand panel. */
const POINTS = [
  'Guardians post once and tutors bid',
  'Compare offers side by side before choosing',
  'Phone numbers stay private until a bid is accepted',
]

/**
 * Only the API knows whether an account was just created, so it says so on the
 * token. This used to be guessed from whether the returned role matched the one
 * the person picked — which is true for almost every returning user, so almost
 * everyone was sent to set-up instead of to their home page.
 *
 * Layout: a two-panel dialog over the landing page on a wide screen. On a
 * phone it is a page of its own — brand at the top, the choice and the button
 * on a sheet below. A small card floating over a blurred marketing page was
 * the phone version before, and it read as a pop-up in front of the real
 * thing rather than as the way in.
 */
export default function Login() {
  const { google } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))

  // Guardians are the larger side of the marketplace and the less restricted,
  // so nobody is nudged toward the role that carries a requirement — unless
  // they arrived from a tutor's link, such as a shared tuition post.
  const [role, setRole] = useState<ApiRole>(next?.startsWith('/tutor/') ? 'tutor' : 'guardian')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // A dialog: Escape closes it, and the landing page under it stays put.
  useEffect(() => {
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') navigate('/')
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
    }
  }, [navigate])

  /**
   * One card for both cases. The role is sent every time but only ever used
   * for an account that does not exist yet — an existing one keeps the role it
   * has, which the API enforces rather than trusting what is asked for.
   */
  async function withGoogle(credential: string) {
    setError(null)
    setBusy(true)
    try {
      const token = await google(credential, role)
      // Back to where they were headed, when it belongs to their role. A
      // brand-new account still goes to set-up first unless it came for a
      // particular post — that post is why they signed up.
      const returning = next?.startsWith(`/${token.role}/`) ? next : null
      const destination = returning ?? (token.is_new ? FIRST_STOP[token.role] : HOME[token.role])
      navigate(destination, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Landing />

      <div className="login">
        <Link className="login__scrim" to="/" aria-label="Close log in" tabIndex={-1} />

        <div className="login__card" role="dialog" aria-modal="true" aria-labelledby="login-title">
          <section className="login__brand">
            <div className="login__brandTop">
              <span className="login__logo">
                <span className="login__mark" aria-hidden="true" />
                TuitionBD
              </span>
              <Link className="login__close" to="/" aria-label="Close">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="m6 6 12 12M18 6 6 18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </Link>
            </div>

            <p className="login__pitch">
              The right tutor, <span>or the right tuition.</span>
            </p>

            <ul className="login__points">
              {POINTS.map((point) => (
                <li key={point}>
                  <span className="login__pointTick" aria-hidden="true">
                    <Check />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </section>

          <section className="login__form">
            <h1 className="login__title" id="login-title">
              Sign in
            </h1>

            <fieldset className="login__roles">
              <legend className="login__legend">Continue as</legend>
              {ROLES.map((option) => (
                <label
                  key={option.id}
                  className={`login__role login__role--${option.id}`}
                  htmlFor={`login-${option.id}`}
                >
                  <input
                    type="radio"
                    name="role"
                    id={`login-${option.id}`}
                    className="login__roleInput"
                    checked={role === option.id}
                    onChange={() => setRole(option.id)}
                    disabled={busy}
                  />
                  <span className="login__roleIcon" aria-hidden="true">
                    <option.Icon />
                  </span>
                  <span className="login__roleText">
                    <span className="login__roleTitle">{option.title}</span>
                    <span className="login__roleDoes">{option.does}</span>
                  </span>
                  <span className="login__roleCheck" aria-hidden="true">
                    <Check />
                  </span>
                </label>
              ))}
            </fieldset>

            {/* The only line that earns its place: without it a new tutor meets
                a refusal instead of a rule. Guardians have no requirement, so
                they are told nothing. */}
            {role === 'tutor' && (
              <p className="login__note">
                New tutors sign up with a university email ending in{' '}
                <strong>.ac.bd</strong>
              </p>
            )}

            <div className="login__action">
              <GoogleButton onCredential={withGoogle} text="continue_with" disabled={busy} />
              {busy && (
                <p className="login__busy" role="status">
                  <span className="login__spinner" aria-hidden="true" />
                  Signing you in…
                </p>
              )}
            </div>

            {error && (
              <p className="login__error" role="alert">
                {error}
              </p>
            )}

            <p className="login__fine">New here? The same button creates your account.</p>
          </section>
        </div>
      </div>
    </>
  )
}
