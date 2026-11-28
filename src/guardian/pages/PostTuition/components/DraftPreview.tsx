import { Clock, MapPin, User } from '@/shared/components/Icon/Icon'
import './DraftPreview.css'

/** What the form holds right now, already in words a tutor would read. */
export interface Draft {
  classes: string[]
  subjects: string[]
  area: string
  days: string[]
  duration: string
  time: string
  budget: string
  tutorPref: string
  note: string
}

/**
 * The post as a tutor will meet it on the board, built from the form as the
 * guardian fills it in.
 *
 * Four steps of separate questions never showed the answers together, so the
 * first time a guardian saw their post whole was after it was already live.
 * This puts it beside the form while they write it — and on a phone, on the
 * last step, as the thing to check before pressing Post.
 */
export default function DraftPreview({ draft, compact = false }: { draft: Draft; compact?: boolean }) {
  const title = draft.classes.filter(Boolean).join(' + ') || 'Class not set'
  const subjects = draft.subjects.length > 0 ? draft.subjects : null

  return (
    <div className={`dprev${compact ? ' dprev--compact' : ''}`}>
      <p className="dprev__label">How tutors will see it</p>

      <div className="dprev__card">
        <div className="dprev__head">
          <h3 className={`dprev__title${draft.classes.some(Boolean) ? '' : ' is-empty'}`}>
            {title}
          </h3>
          <p className="dprev__price">
            {draft.budget ? `৳${draft.budget}` : '৳—'}
            <span>/month</span>
          </p>
        </div>

        {subjects ? (
          <ul className="dprev__subjects">
            {subjects.slice(0, 6).map((s) => (
              <li key={s}>{s}</li>
            ))}
            {subjects.length > 6 && <li>+{subjects.length - 6}</li>}
          </ul>
        ) : (
          <p className="dprev__empty">Subjects appear here as you add them</p>
        )}

        <ul className="dprev__facts">
          <li className={draft.area ? '' : 'is-empty'}>
            <MapPin />
            {draft.area || 'Area not set'}
          </li>
          <li className={draft.days.length > 0 ? '' : 'is-empty'}>
            <Clock />
            {draft.days.length > 0 ? draft.days.join(', ') : 'No days picked'} · {draft.duration} ·{' '}
            {draft.time}
          </li>
          <li>
            <User />
            {draft.tutorPref}
          </li>
        </ul>

        {draft.note && <p className="dprev__note">{draft.note}</p>}
      </div>

      {!compact && (
        <ul className="dprev__promises">
          <li>Your number stays private until you accept a bid.</li>
          <li>Compare every offer side by side against your budget.</li>
          <li>Shortlist tutors to chat with them before you decide.</li>
        </ul>
      )}
    </div>
  )
}
