import { useState } from 'react'
import { Star } from '@/shared/components/Icon/Icon'
import { ApiError, api } from '@/shared/api/client'
import './RateTutor.css'

interface Props {
  postId: number
  tutorName: string
  /** The rating already given, 1-5, or null if this is the first. */
  value: number | null
  comment: string | null
  /** Reports what was saved, so the card it sits in can keep its own copy. */
  onSaved: (rating: number, comment: string | null) => void
}

const LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']

/**
 * The guardian's rating of the tutor they hired, on one tuition.
 *
 * Five stars and an optional line, saved on the click rather than behind a
 * separate Save: a rating is one decision, and making someone confirm it
 * turns a two-second act into a form. The comment, which is the part people
 * actually hesitate over, keeps its own button.
 *
 * Shows what was given once there is one, because a guardian coming back to
 * the page should see their own rating rather than an empty row that invites
 * them to do it again.
 */
export default function RateTutor({ postId, tutorName, value, comment, onSaved }: Props) {
  const [hover, setHover] = useState(0)
  const [note, setNote] = useState(comment ?? '')
  const [writing, setWriting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The stars follow the pointer while it is over them, and the saved value
  // the rest of the time.
  const shown = hover || value || 0

  async function save(rating: number, nextNote: string | null) {
    setError(null)
    setBusy(true)
    try {
      await api(`/tuitions/${postId}/review`, {
        method: 'PUT',
        body: { rating, comment: nextNote },
      })
      onSaved(rating, nextNote)
      setWriting(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save that rating')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rate">
      <div className="rate__row">
        <span className="rate__label">
          {value ? 'You rated' : 'Rate'} {tutorName}
        </span>

        <div
          className="rate__stars"
          role="radiogroup"
          aria-label={`Rate ${tutorName} out of 5`}
          onPointerLeave={() => setHover(0)}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={`${n} out of 5 — ${LABELS[n]}`}
              className={`rate__star${n <= shown ? ' is-on' : ''}`}
              disabled={busy}
              onPointerEnter={() => setHover(n)}
              onFocus={() => setHover(n)}
              onBlur={() => setHover(0)}
              onClick={() => save(n, note.trim() || null)}
            >
              <Star filled={n <= shown} />
            </button>
          ))}
        </div>

        {shown > 0 && <span className="rate__word">{LABELS[shown]}</span>}
      </div>

      {/* The comment is the part people stop and think about, so it stays out
          of the way until it is asked for. */}
      {value !== null && !writing && (
        <button type="button" className="rate__link" onClick={() => setWriting(true)}>
          {note ? 'Edit your note' : 'Add a note'}
        </button>
      )}

      {note && !writing && <p className="rate__note">{note}</p>}

      {writing && (
        <div className="rate__editor">
          <textarea
            className="textarea"
            rows={2}
            maxLength={600}
            placeholder={`What was ${tutorName} like to work with?`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="rate__editorActions">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setNote(comment ?? '')
                setWriting(false)
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={busy || value === null}
              onClick={() => value !== null && save(value, note.trim() || null)}
            >
              {busy ? 'Saving…' : 'Save note'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="rate__error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
