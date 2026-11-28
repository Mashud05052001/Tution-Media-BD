import { useEffect, useRef, useState } from 'react'
import type { TutorBid } from '@/shared/types'
import { Check, MessageCircle, Phone, Star } from '@/shared/components/Icon/Icon'
import { avatarTone } from '@/shared/api/adapt'
import './TutorBidCard.css'

interface Props {
  bid: TutorBid
  /** Disabled while any decision on this post is in flight. */
  busy?: boolean
  onAccept: () => void
  onShortlist: () => void
  onDecline: () => void
  /** Opens (or re-opens) the thread with this tutor. */
  onMessage: () => void
  /** Other bids still in the running — the ones accepting this one closes. */
  othersLive?: number
}

const STATUS_TAG: Partial<Record<TutorBid['status'], { label: string; tone: string }>> = {
  accepted: { label: 'Hired', tone: 'ok' },
  shortlisted: { label: 'Shortlisted', tone: 'warn' },
  declined: { label: 'Declined', tone: 'neutral' },
}


/**
 * One tutor, as the guardian compares them.
 *
 * Built to be read down a column: who, what they charge against the budget,
 * then why. The star rating and review count sat beside every name even when
 * both were empty, which is most tutors on a new marketplace — "★ — (0
 * reviews)" is worse than nothing, so they appear only once there is a rating.
 */
export default function TutorBidCard({
  bid,
  busy,
  onAccept,
  onShortlist,
  onDecline,
  onMessage,
  othersLive = 0,
}: Props) {
  /**
   * Accepting asks once.
   *
   * It is the one decision here that cannot be taken back: the API fills the
   * post, hands both numbers over and declines every other bid, notifying
   * each of those tutors. It used to happen on a single tap of a button that
   * sat beside Shortlist, so the confirmation says exactly that.
   */
  const [confirming, setConfirming] = useState(false)
  const confirmRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (confirming) confirmRef.current?.focus()
  }, [confirming])
  const firstName = bid.name.split(' ')[0]

  const overBudget = bid.vsBudget.includes('above')
  const underBudget = bid.vsBudget.includes('below')
  const decided = bid.status === 'accepted' || bid.status === 'declined'
  const rated = bid.rating !== '—'
  // Shortlisting is what opens the conversation, and the API enforces that.
  // Offering the button before then meant a guardian pressed Message on a
  // pending bid and got a refusal explaining a rule they had no way to see.
  const canMessage = bid.status === 'shortlisted' || bid.status === 'accepted'
  const tag = STATUS_TAG[bid.status]

  return (
    <article className={`tbid tbid--${bid.status}`}>
      <div className="tbid__head">
        <span className={`tbid__avatar tone-${avatarTone(bid.name)}`} aria-hidden="true">
          {bid.initials}
          {bid.verified && (
            <span className="tbid__verified" title="Identity verified">
              <Check />
            </span>
          )}
        </span>

        <div className="tbid__who">
          <h3 className="tbid__name">
            <span className="tbid__nameText">{bid.name}</span>
            {tag && <span className={`tbid__tag tbid__tag--${tag.tone}`}>{tag.label}</span>}
          </h3>
          <p className="tbid__meta">
            {bid.institution || 'Institution not listed'}
          </p>
          <p className="tbid__meta tbid__meta--soft">
            {bid.experience}
            {rated && (
              <span className="tbid__rating">
                <Star filled />
                {bid.rating}
                <span className="tbid__reviews">({bid.reviews})</span>
              </span>
            )}
          </p>
        </div>

        <div className="tbid__priceBox">
          <p className="tbid__price">{bid.amount}</p>
          <p
            className={`tbid__vs${overBudget ? ' is-over' : underBudget ? ' is-under' : ''}`}
          >
            {bid.vsBudget}
          </p>
        </div>
      </div>

      {bid.message && (
        <blockquote className="tbid__message">
          <p>{bid.message}</p>
        </blockquote>
      )}

      {bid.subjects.length > 0 && (
        <ul className="tbid__subjects">
          {bid.subjects.map((subject) => (
            <li key={subject} className="tbid__subject">
              {subject}
            </li>
          ))}
        </ul>
      )}

      {/* Hiring someone is the moment their number is earned, so it belongs on
          the card where the hiring happened — not only on Updates, which is
          where a guardian had to go looking for it. */}
      {bid.status === 'accepted' && (
        <p className="tbid__contact">
          <Phone className="tbid__contactIcon" />
          {bid.phone ? (
            <a href={`tel:${bid.phone.replace(/\s/g, '')}`}>{bid.phone}</a>
          ) : (
            <span className="tbid__noPhone">
              {bid.name.split(' ')[0]} has not added a number yet — message them instead
            </span>
          )}
        </p>
      )}

      {confirming && !decided ? (
        <div
          className="tbid__confirm"
          role="alertdialog"
          aria-labelledby={`confirm-${bid.id}`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setConfirming(false)
          }}
        >
          <p className="tbid__confirmText" id={`confirm-${bid.id}`}>
            <strong>
              Accept {firstName}'s bid of {bid.amount}/month?
            </strong>{' '}
            {firstName} gets your phone number and this post closes to new bids.
            {othersLive > 0 &&
              ` The other ${othersLive} ${othersLive === 1 ? 'tutor is' : 'tutors are'} told someone else was chosen.`}{' '}
            This cannot be undone.
          </p>
          <div className="tbid__confirmActions">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setConfirming(false)}
              disabled={busy}
            >
              Not yet
            </button>
            <button
              ref={confirmRef}
              type="button"
              className="btn btn--accent btn--sm"
              onClick={onAccept}
              disabled={busy}
            >
              {busy ? 'Accepting…' : `Yes, accept ${firstName}`}
            </button>
          </div>
        </div>
      ) : (
        (canMessage || !decided) && (
          <div className="tbid__actions">
            {canMessage && (
              <button
                type="button"
                className="btn btn--ghost btn--sm tbid__chat"
                onClick={onMessage}
                disabled={busy}
              >
                <MessageCircle />
                Message
              </button>
            )}

            {!decided && (
              <>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  onClick={onDecline}
                  disabled={busy}
                >
                  Decline
                </button>
                {bid.status !== 'shortlisted' && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={onShortlist}
                    disabled={busy}
                    title="Shortlisting opens a chat with this tutor"
                  >
                    Shortlist
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--primary btn--sm tbid__accept"
                  onClick={() => setConfirming(true)}
                  disabled={busy}
                >
                  <Check />
                  Accept
                </button>
              </>
            )}
          </div>
        )
      )}
    </article>
  )
}
