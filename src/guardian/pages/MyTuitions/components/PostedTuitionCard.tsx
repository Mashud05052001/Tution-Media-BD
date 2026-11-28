import { Link } from 'react-router-dom'
import { ArrowRight, Clock, Family, MapPin } from '@/shared/components/Icon/Icon'
import type { PostedTuition } from '@/shared/types'
import './PostedTuitionCard.css'

/**
 * One of the guardian's own posts.
 *
 * What they come here for is how many bids have arrived and whether it is
 * their turn to do something, so that leads: a tag at the top says which,
 * and the footer holds the one thing to do about it. What they typed in when
 * posting — the subjects, the days, the budget — is there to recognise the
 * post by, not to be read again.
 *
 * The whole card is the link. A guardian on a phone aims at the card, not at
 * a 34px button in its corner, and the bids page is also where a post with
 * no bids yet is shown in full.
 */
export default function PostedTuitionCard({ post }: { post: PostedTuition }) {
  const title = post.students.map((s) => s.classLabel).join(' + ')
  const subjects = [...new Set(post.students.flatMap((s) => s.subjects))]
  const hasBids = post.bidCount > 0
  const state = post.status === 'filled' ? 'hired' : hasBids ? 'review' : 'waiting'
  const students = post.students.length

  return (
    <Link to={`/guardian/bids/${post.id}`} className={`gcard gcard--${state}`}>
      <div className="gcard__top">
        {state === 'review' ? (
          <span className="gcard__tag gcard__tag--review">
            <span className="gcard__tagDot" aria-hidden="true" />
            {post.bidCount} {post.bidCount === 1 ? 'bid' : 'bids'} to review
          </span>
        ) : state === 'waiting' ? (
          <span className="gcard__tag gcard__tag--waiting">
            <span className="gcard__tagDot" aria-hidden="true" />
            Live · waiting for bids
          </span>
        ) : (
          <span className="gcard__tag gcard__tag--hired">Tutor hired</span>
        )}
        <span className="gcard__code">
          {post.code} · {post.postedLabel}
        </span>
      </div>

      <div className="gcard__head">
        <div className="gcard__lede">
          <h3 className="gcard__title">{title}</h3>
          {students > 1 && (
            <p className="gcard__students">
              <Family />
              {students} students
            </p>
          )}
        </div>

        <div className="gcard__price">
          <span className="gcard__amount">{post.budget}</span>
          <span className="gcard__per">monthly budget</span>
        </div>
      </div>

      <ul className="gcard__subjects">
        {subjects.slice(0, 4).map((subject) => (
          <li key={subject} className="gcard__subject">
            {subject}
          </li>
        ))}
        {subjects.length > 4 && <li className="gcard__subject">+{subjects.length - 4}</li>}
      </ul>

      <div className="gcard__facts">
        <span className="gcard__fact">
          <MapPin />
          {post.area}
        </span>
        <span className="gcard__fact">
          <Clock />
          {post.days.join(', ')} · {post.duration} ·{' '}
          <span className="gcard__time">{post.timeOfDay}</span>
        </span>
      </div>

      <div className="gcard__foot">
        <span className="gcard__cta">
          {state === 'review' ? 'Review bids' : 'View post'}
          <ArrowRight />
        </span>
      </div>
    </Link>
  )
}
