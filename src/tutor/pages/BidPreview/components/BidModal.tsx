import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Clock, Lock, MapPin, User } from '@/shared/components/Icon/Icon'
import StudentList from '@/shared/components/StudentList/StudentList'
import { classSummary } from '@/shared/data/tuitions'
import { api, ApiError } from '@/shared/api/client'
import { taka } from '@/shared/api/adapt'
import { formatTaka } from '@/shared/components/form/money'
import { useToast } from '@/shared/chrome/useToast'
import ShareButton from '@/shared/components/ShareButton/ShareButton'
import { tuitionShareText, tuitionShareUrl } from '@/shared/components/ShareButton/shareText'
import type { ApiTuition } from '@/shared/api/types'
import type { Tuition } from '@/shared/types'
import './BidModal.css'

const GENDER_LABEL: Record<Tuition['genderPref'], string> = {
  any: 'Tutor of any gender',
  male: 'Male tutor',
  female: 'Female tutor',
}

interface Props {
  tuition: Tuition
  /** Raw record, for the numbers the form needs unformatted. */
  raw: ApiTuition
}

/**
 * The whole of one post, and the bid form beside it.
 *
 * This is where the detail the board card used to carry now lives: the street
 * address, the reference code, the guardian's note and who they are looking
 * for. The card is for deciding whether to open this; this is for deciding
 * what to offer.
 */
export default function BidModal({ tuition, raw }: Props) {
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()

  /**
   * Closing goes back, when there is a back to go to.
   *
   * The sheet is laid over whichever page opened it, so dismissing it should
   * return to that page — not to the board, which is where every close link
   * used to point regardless of where the reader came from. The href stays a
   * real route so right-click and open-in-new-tab still work.
   */
  const overlaid = Boolean((location.state as { background?: unknown } | null)?.background)
  function close(event: React.MouseEvent) {
    if (!overlaid) return
    event.preventDefault()
    navigate(-1)
  }

  /**
   * Behave like a sheet: Escape closes it, and the page under it stays put.
   *
   * Without the lock, a scroll that reached the end of the sheet carried on
   * into the board behind it, so closing the sheet landed somewhere else on
   * the board than where it was opened.
   */
  useEffect(() => {
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (overlaid) navigate(-1)
      else navigate('/tutor/tuitions')
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
    }
  }, [overlaid, navigate])

  /**
   * Drag the sheet down by its header to put it away.
   *
   * On a phone it looks like a bottom sheet — it rises from the bottom edge
   * and carries a grab handle — so it should go the way bottom sheets go.
   * Only the header drags, so scrolling the post and typing in the form are
   * never mistaken for a dismissal. Past ~110px it slides out and closes;
   * short of that it springs back.
   */
  const sheetRef = useRef<HTMLFormElement>(null)
  const drag = useRef<{ startY: number; dy: number } | null>(null)

  function dismiss() {
    if (overlaid) navigate(-1)
    else navigate('/tutor/tuitions')
  }

  function onDragStart(event: React.TouchEvent) {
    if (window.innerWidth > 760 || !sheetRef.current) return
    drag.current = { startY: event.touches[0].clientY, dy: 0 }
    sheetRef.current.style.transition = 'none'
  }

  function onDragMove(event: React.TouchEvent) {
    const sheet = sheetRef.current
    if (!drag.current || !sheet) return
    const dy = Math.max(0, event.touches[0].clientY - drag.current.startY)
    drag.current.dy = dy
    sheet.style.transform = `translateY(${dy}px)`
  }

  function onDragEnd() {
    const sheet = sheetRef.current
    const done = drag.current
    drag.current = null
    if (!done || !sheet) return
    sheet.style.transition = 'transform var(--dur) var(--ease-out)'
    if (done.dy > 110) {
      sheet.style.transform = 'translateY(100%)'
      window.setTimeout(dismiss, 180)
    } else {
      sheet.style.transform = ''
    }
  }

  // Grouped as typed: 25,000 and 2,500 are one keystroke apart.
  const [amount, setAmount] = useState(formatTaka(raw.my_bid?.amount ?? raw.budget))
  const [message, setMessage] = useState(raw.my_bid?.message ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Set once the unlock has been bought in this sitting, so a failed submit
  // after a successful unlock does not charge for the same attempt twice.
  const [unlocked, setUnlocked] = useState(false)

  // The first bid on a post is free; bidding again after a decline is not.
  // Editing a bid nobody has ruled on stays free, which is why this keys off
  // the API's own flag rather than off the status alone.
  const owesFee = Boolean(raw.my_bid?.rebid_required) && !unlocked
  const fee = raw.my_bid?.rebid_fee ?? 0

  const value = Number(amount.replace(/,/g, ''))
  const valid = Number.isFinite(value) && value >= 500 && value <= 100000
  const delta = value - raw.budget
  const presets = [raw.budget - 500, raw.budget, raw.budget + 500].filter((n) => n >= 500)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!valid) return
    setError(null)
    setBusy(true)
    try {
      if (owesFee) {
        // Unlock first, then bid. Two calls rather than one because the
        // charge and the bid are different things to retry: if the bid fails
        // after this succeeds, `unlocked` keeps the next attempt free.
        await api(`/tuitions/${raw.id}/rebid-unlock`, { method: 'POST' })
        setUnlocked(true)
      }
      await api(`/tuitions/${raw.id}/bids`, {
        method: 'POST',
        body: { amount: value, message: message.trim() || null },
      })
      toast(raw.my_bid ? 'Bid updated' : 'Bid sent — you will be notified when they decide')
      navigate('/tutor/bids', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bmodal__layer">
      <Link
        className="bmodal__scrim"
        to="/tutor/tuitions"
        aria-label="Close"
        onClick={close}
      />

      <form
        className="bmodal"
        ref={sheetRef}
        onSubmit={submit}
        role="dialog"
        aria-labelledby="bmodal-title"
        aria-modal="true"
      >
        <header
          className="bmodal__head"
          onTouchStart={onDragStart}
          onTouchMove={onDragMove}
          onTouchEnd={onDragEnd}
          onTouchCancel={onDragEnd}
        >
          <div className="bmodal__headText">
            <h2 className="bmodal__title" id="bmodal-title">
              {classSummary(tuition.students)}
            </h2>
            <p className="bmodal__code">
              {tuition.area} · {tuition.code} · posted {tuition.postedLabel}
            </p>
          </div>

          <ShareButton
            className="bmodal__share"
            url={tuitionShareUrl(raw.id)}
            title={`${classSummary(tuition.students)} tuition in ${tuition.area}`}
            text={tuitionShareText({
              classes: tuition.students.map((s) => s.classLabel),
              subjects: [...new Set(tuition.students.flatMap((s) => s.subjects))],
              area: tuition.area,
              days: tuition.days.length,
              money: tuition.salary,
              code: tuition.code,
            })}
          />

          <Link className="bmodal__close" to="/tutor/tuitions" aria-label="Close" onClick={close}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="m6 6 12 12M18 6 6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </Link>
        </header>

        <div className="bmodal__body">
          <section className="bmodal__detail">
            {/* The heading above already names the classes. With one student
                that made the first two lines of the sheet identical, so the
                list repeats them only when there are siblings to tell apart. */}
            <StudentList
              students={tuition.students}
              highlightMatches
              showClass={tuition.students.length > 1}
            />

            <ul className="bmodal__facts">
              <li>
                <Clock />
                {tuition.days.join(', ')} · {tuition.duration} ·{' '}
                <span className="bmodal__time">{tuition.timeOfDay}</span>
              </li>
              <li>
                <MapPin />
                {tuition.address}
              </li>
              <li>
                <User />
                {/* Labelled, because the student's own gender is three lines
                    up and the two read as the same fact repeated otherwise. */}
                Wants a {GENDER_LABEL[tuition.genderPref].toLowerCase()} ·{' '}
                {tuition.bidCountLabel}
              </li>
            </ul>

            {tuition.note && (
              <blockquote className="bmodal__note">
                <span className="t-label">From the guardian</span>
                {tuition.note}
              </blockquote>
            )}
          </section>

          <section className="bmodal__form">
            <div className="bmodal__budget">
              <span>Their budget</span>
              <strong>{tuition.salary}/month</strong>
            </div>

            <label className="field">
              <span className="field__label">Your monthly rate</span>
              <div className="bmodal__amount">
                <span className="bmodal__currency" aria-hidden="true">
                  ৳
                </span>
                <input
                  className="bmodal__input"
                  type="text"
                  inputMode="numeric"
                  enterKeyHint="done"
                  value={amount}
                  onChange={(e) => setAmount(formatTaka(e.target.value))}
                />
              </div>
            </label>

            <div className="bmodal__presets">
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`chip${value === preset ? ' chip--on' : ''}`}
                  onClick={() => setAmount(formatTaka(preset))}
                >
                  {taka(preset)}
                </button>
              ))}
            </div>

            <p
              className={`bmodal__hint${
                !valid ? ' is-error' : delta < 0 ? ' is-under' : delta > 0 ? ' is-over' : ''
              }`}
              aria-live="polite"
            >
              {!valid
                ? 'Enter an amount between ৳500 and ৳100,000.'
                : delta === 0
                  ? 'Matches their budget.'
                  : delta < 0
                    ? `${taka(-delta)} below budget.`
                    : `${taka(delta)} above budget — say why below.`}
            </p>

            <label className="field">
              <span className="field__label">
                Message
                <span className="bmodal__counter">{message.length}/240</span>
              </span>
              <textarea
                className="textarea"
                rows={3}
                maxLength={240}
                placeholder="Your institution, relevant experience, and how far you live from the area."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>

            {owesFee && (
              <p className="bmodal__fee">
                <strong>This guardian declined your last bid.</strong> Bidding again
                on it costs {taka(fee)}, charged when you submit.
              </p>
            )}

            {error && (
              <p className="bmodal__error" role="alert">
                {error}
              </p>
            )}
          </section>
        </div>

        <footer className="bmodal__foot">
          <p className="bmodal__privacy">
            <Lock />
            Your number stays hidden until they accept.
          </p>
          <Link className="btn btn--ghost" to="/tutor/tuitions" onClick={close}>
            Cancel
          </Link>
          <button className="btn btn--primary" type="submit" disabled={!valid || busy}>
            {busy
              ? 'Sending…'
              : owesFee
                ? `Pay ${taka(fee)} and bid again`
                : raw.my_bid
                  ? 'Update bid'
                  : 'Submit bid'}
          </button>
        </footer>
      </form>
    </div>
  )
}
