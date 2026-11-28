import { Link, useLocation } from 'react-router-dom'
import { api } from '@/shared/api/client'
import { useToast } from '@/shared/chrome/useToast'
import {
  ArrowRight,
  Bookmark,
  Clock,
  MapPin,
  RotateCcw,
  Star,
  User,
} from '@/shared/components/Icon/Icon'
import ShareButton from '@/shared/components/ShareButton/ShareButton'
import { tuitionShareText, tuitionShareUrl } from '@/shared/components/ShareButton/shareText'
import type { ApiTuition } from '@/shared/api/types'
import type { Bid, Tuition } from '@/shared/types'
import './TuitionCard.css'

/**
 * Warm the bid sheet's chunk before it is asked for.
 *
 * The sheet is a lazy route, so the first tap used to pay for a download
 * before anything could render. Vite caches the module, so calling this on
 * hover or focus costs nothing the second time and the tap finds it there.
 */
function prefetchBidSheet() {
  void import('@/tutor/pages/BidPreview/BidPreview')
}

const STUDENT_GENDER: Record<Tuition['students'][number]['gender'], string> = {
  boy: 'Boy',
  girl: 'Girl',
}

const BID_STATUS_LABEL: Record<Bid['status'], string> = {
  pending: 'Bid placed',
  shortlisted: 'Shortlisted',
  accepted: 'Accepted',
  declined: 'Declined',
}

interface Props {
  tuition: Tuition
  /**
   * The unformatted record behind `tuition`, handed to the bid sheet through
   * the link so it can paint immediately instead of refetching this post.
   */
  raw?: ApiTuition
  /**
   * Reports the new saved state so the board can update just this card.
   * The id is the adapted, string-typed one this component renders with.
   */
  onSavedChange?: (id: string, saved: boolean) => void
}

/**
 * One post on the board.
 *
 * Carries what a tutor scans for and nothing else: what is being taught, where,
 * when, and for how much. The reference code, the street address, the
 * guardian's note and the gender preference were all on here too — four more
 * things to read past on every card, when every one of them is a detail you
 * want *after* deciding a tuition is worth opening. They are on the bid screen,
 * which is one tap away.
 */
export default function TuitionCard({ tuition, raw, onSavedChange }: Props) {
  const location = useLocation()
  const toast = useToast()

  /**
   * Flip the bookmark immediately, then persist.
   *
   * The write is a 204 with nothing to read back, so waiting on it before
   * showing the result only exposed the round trip. If it fails it goes back.
   */
  async function toggleSaved() {
    const next = !tuition.saved
    onSavedChange?.(tuition.id, next)
    try {
      await api(`/tuitions/${tuition.id}/save`, { method: next ? 'POST' : 'DELETE' })
      // Says where it went: the saved list is a tab on My Bids, which nothing
      // on the board points at.
      toast(next ? 'Saved — find it under My Bids → Saved' : 'Removed from saved')
    } catch (err) {
      onSavedChange?.(tuition.id, !next)
      toast('Could not change the bookmark', 'bad')
      console.error('[board] could not change the bookmark', err)
    }
  }

  const title = tuition.students.map((s) => s.classLabel).join(' + ')
  /**
   * Who is being taught — "Boy", "Girl", or "Boy + Girl" for siblings.
   *
   * A tutor needs this before deciding whether to open a post, not after:
   * plenty of guardians and plenty of tutors have a preference, and it was
   * only on the bid sheet. De-duplicated, so two boys read as "Boy" rather
   * than "Boy + Boy".
   */
  const genders = [...new Set(tuition.students.map((s) => STUDENT_GENDER[s.gender]))].join(' + ')
  // Every subject across the students, with the tutor's own listed first so
  // the reason a post matches is the first thing read.
  const mine = new Set(tuition.students.flatMap((s) => s.matchedSubjects))
  const subjects = [...new Set(tuition.students.flatMap((s) => s.subjects))].sort(
    (a, b) => Number(mine.has(b)) - Number(mine.has(a)),
  )

  // A declined bid is not the end of it: the post is still open, and the API
  // resets the existing row rather than refusing a second bid. Saying so here
  // saves the tutor going to My Bids to find the only button that offered it.
  const declined = tuition.bid?.status === 'declined'
  const bidHref = `/tutor/bid/${tuition.id}`
  // `background` keeps this page on screen under the sheet; `post` lets the
  // sheet paint from the row already in hand instead of refetching it.
  const bidState = { post: raw, background: location }

  return (
    <article
      className={`tcard${tuition.isMatch ? ' is-match' : ''}`}
      onPointerEnter={prefetchBidSheet}
    >
      <div className="tcard__head">
        <div className="tcard__lede">
          <h3 className="tcard__title">
            {/* The whole card opens the post: this link stretches over it
                (see .tcard__link), and the bookmark and buttons sit above it.
                Before, a card with a bid on it had no way into the post at
                all — the only link was the button that bidding removed. */}
            <Link className="tcard__link" to={bidHref} state={bidState} onFocus={prefetchBidSheet}>
              {title}
            </Link>
            {tuition.students.length > 1 && (
              <span className="tcard__siblings">{tuition.students.length} students</span>
            )}
          </h3>
          {/* Where and who, as two marks rather than three greys separated by
              dots. Both are decisions a tutor makes before reading anything
              else on the card — the commute and whether they teach that
              student — and sharing a line with "20m ago" buried them. */}
          <p className="tcard__where">
            <span className="tcard__area">
              <MapPin />
              {tuition.area}
            </span>
            <span className="tcard__gender">
              <User />
              {genders}
            </span>
            <span className="tcard__posted">{tuition.postedLabel}</span>
          </p>
        </div>

        <div className="tcard__price">
          <span className="tcard__amount">{tuition.salary}</span>
          <span className="tcard__per">/month</span>
        </div>
      </div>

      <ul className="tcard__subjects">
        {subjects.slice(0, 5).map((subject) => (
          <li key={subject} className={`chip${mine.has(subject) ? ' chip--mine' : ''}`}>
            {subject}
          </li>
        ))}
        {subjects.length > 5 && <li className="chip chip--more">+{subjects.length - 5}</li>}
      </ul>

      <p className="tcard__when">
        <Clock />
        {tuition.days.join(', ')}
        <span className="tcard__dot" aria-hidden="true" />
        {tuition.duration}
        <span className="tcard__dot" aria-hidden="true" />
        <span className="tcard__time">{tuition.timeOfDay}</span>
      </p>

      <div className="tcard__foot">
        {/* Grouped so the row can wrap as one thing rather than breaking
            between a label and the button it belongs to. The declined state
            carries five children at once — match, count, save, status and
            "Bid again · ৳50" — which overflowed a single flex row. */}
        <div className="tcard__meta">
          {tuition.isMatch && (
            <span className="tcard__match">
              <Star filled />
              Matches you
            </span>
          )}
          <span className="tcard__bids">{tuition.bidCountLabel}</span>
        </div>

        <div className="tcard__actions">
        <ShareButton
          url={tuitionShareUrl(tuition.id)}
          title={`${title} tuition in ${tuition.area}`}
          text={tuitionShareText({
            classes: tuition.students.map((s) => s.classLabel),
            subjects,
            area: tuition.area,
            days: tuition.days.length,
            money: tuition.salary,
            code: tuition.code,
          })}
        />
        <button
          type="button"
          className={`tcard__save${tuition.saved ? ' is-on' : ''}`}
          aria-pressed={tuition.saved}
          aria-label={tuition.saved ? 'Remove from saved' : 'Save this tuition'}
          onClick={toggleSaved}
        >
          <Bookmark filled={tuition.saved} />
        </button>

        {tuition.bid && (
          <span className={`tcard__placed tcard__placed--${tuition.bid.status}`}>
            {BID_STATUS_LABEL[tuition.bid.status]} · {tuition.bid.amount}
          </span>
        )}

        {(!tuition.bid || declined) && (
          <Link
            className="btn btn--primary btn--sm"
            to={bidHref}
            state={bidState}
            onPointerEnter={prefetchBidSheet}
            onFocus={prefetchBidSheet}
          >
            {declined ? (
              <>
                <RotateCcw />
                {/* The price belongs on the button, not behind it. Finding
                    out a second bid costs money only after opening the sheet
                    is the kind of surprise that reads as a trick. */}
                Bid again
                {tuition.bid?.rebidRequired && tuition.bid.rebidFee
                  ? ` · ${tuition.bid.rebidFee}`
                  : ''}
              </>
            ) : (
              <>
                Place bid
                <ArrowRight />
              </>
            )}
          </Link>
        )}
        </div>
      </div>
    </article>
  )
}
