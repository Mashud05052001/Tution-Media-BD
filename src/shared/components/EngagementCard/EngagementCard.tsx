import { Link } from 'react-router-dom'
import { Check, Clock, MapPin, MessageCircle, Phone, Star } from '@/shared/components/Icon/Icon'
import RateTutor from '@/shared/components/RateTutor/RateTutor'
import { dayLabels, durationLabel, initialsOf, taka, timeAgo } from '@/shared/api/adapt'
import { TIMES } from '@/shared/data/tuitions'
import type { ApiEngagement } from '@/shared/api/types'
import './EngagementCard.css'

interface Props {
  engagement: ApiEngagement
  /** "/tutor" or "/guardian" — where this card's links live. */
  home: string
  /** What the other party is to the reader: "Guardian" or "Tutor". */
  counterpartLabel: string
  /** Arrived here from a notification naming this post. */
  highlighted?: boolean
  /**
   * Lets the reader rate the other party. Passed only by the guardian's page:
   * rating runs one way, because the guardian is the one who hired.
   */
  onRated?: (rating: number, comment: string | null) => void
}

/** +8801712345678, from the 01712345678 the API stores — for the tel: link. */
function dialable(phone: string): string {
  return `+880${phone.replace(/^0/, '')}`
}

/** +880 1712 345678 — the same number spaced for reading, as everywhere else. */
function readable(phone: string): string {
  const d = phone.replace(/^0/, '')
  return `+880 ${d.slice(0, 4)} ${d.slice(4)}`
}

/**
 * A settled arrangement, from whichever side is looking.
 *
 * Shared because both sides need exactly the same things — what was agreed,
 * who with, and two ways to reach them — and the only difference is which seat
 * the reader is in. It sits on the tutor's Accepted tab and on the guardian's
 * Updates page.
 */
export default function EngagementCard({
  engagement: e,
  home,
  counterpartLabel,
  highlighted = false,
  onRated,
}: Props) {
  /**
   * The whole location in one place.
   *
   * `post_title` is "Class 9 · Kumarpara" — it carries the area, which put
   * the area in the heading, the street in the pin line below it, and the
   * area again in the party row. Three mentions and no single line you could
   * read an address off. The heading names the classes now and the pin
   * carries the address and the area together.
   */
  const classes = e.students.map((s) => s.class_label).join(' + ') || 'Tuition'
  const where = [e.address, e.area].filter(Boolean).join(', ')
  // Dropped when it is the area the pin line has already given.
  const partySubtitle = e.other.subtitle && e.other.subtitle !== e.area ? e.other.subtitle : ''

  const delta = e.amount - e.budget
  const vsBudget =
    delta === 0
      ? 'at your budget'
      : delta < 0
        ? `${taka(-delta)} under budget`
        : `${taka(delta)} over budget`

  return (
    <article id={`post-${e.post_id}`} className={`eng${highlighted ? ' is-highlighted' : ''}`}>
      <div className="eng__top">
        <span className="eng__badge">
          <Check className="eng__badgeIcon" /> Confirmed
        </span>
        <span className="eng__when">
          {/* Accepted before the decision time was recorded, so there is
              nothing to say — and no separator to leave hanging. */}
          {e.decided_at ? `${timeAgo(e.decided_at)} · ` : ''}
          {e.post_code}
        </span>
      </div>

      {/* What was agreed sits beside the detail rather than under it. On its
          own row the amount took the full width of the card to say one
          number, which pushed the tutor and the two ways to reach them below
          the fold on a phone. */}
      <div className="eng__body">
        <div className="eng__main">
          <h3 className="eng__title">{classes}</h3>

          <ul className="eng__facts">
            <li>
              <Clock className="eng__factIcon" />
              {dayLabels(e.days).join(', ')} · {durationLabel(e.duration_hours)} ·{' '}
              {/* The label, not the raw value: "evening" was the one lowercase
                  time of day in the app. */}
              {TIMES.find((t) => t.id === e.time_of_day)?.label ?? e.time_of_day}
            </li>
            <li>
              <MapPin className="eng__factIcon" />
              {where}
            </li>
          </ul>
        </div>

        <div className="eng__deal">
          <p className="eng__amount">{taka(e.amount)}</p>
          <p className="eng__amountNote">per month</p>
          <p className="eng__vsBudget">{vsBudget}</p>
        </div>
      </div>

      <div className="eng__party">
        <span className="eng__avatar" aria-hidden="true">
          {initialsOf(e.other.name)}
        </span>
        <div className="eng__partyText">
          <p className="eng__partyName">{e.other.name}</p>
          <p className="eng__partyMeta">
            {counterpartLabel}
            {partySubtitle ? ` · ${partySubtitle}` : ''}
          </p>
        </div>
      </div>

      <div className="eng__actions">
        {e.thread_id != null && (
          <Link className="eng__action eng__action--primary" to={`${home}/messages/${e.thread_id}`}>
            <MessageCircle className="eng__actionIcon" />
            Message
            {e.unread > 0 && <span className="eng__unread">{e.unread}</span>}
          </Link>
        )}
        {e.other.phone ? (
          <a className="eng__action" href={`tel:${dialable(e.other.phone)}`}>
            <Phone className="eng__actionIcon" />
            {readable(e.other.phone)}
          </a>
        ) : (
          <span className="eng__action is-disabled" title="They have not added a number yet">
            <Phone className="eng__actionIcon" />
            No number yet
          </span>
        )}
      </div>

      {onRated ? (
        <RateTutor
          postId={e.post_id}
          tutorName={e.other.name}
          value={e.my_rating}
          comment={e.my_rating_comment}
          onSaved={onRated}
        />
      ) : (
        /* The tutor's side: read-only, and absent until there is something to
           show. An empty row of grey stars on every arrangement reads as a
           bad score rather than as no score. */
        e.my_rating !== null && (
          <div className="eng__rated">
            <span className="eng__ratedStars" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} filled={n <= (e.my_rating ?? 0)} />
              ))}
            </span>
            <span>Rated {e.my_rating} out of 5 by this guardian</span>
            {e.my_rating_comment && (
              <p className="eng__ratedNote">{e.my_rating_comment}</p>
            )}
          </div>
        )
      )}
    </article>
  )
}
