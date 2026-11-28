import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, MessageCircle, Phone } from '@/shared/components/Icon/Icon'
import { api } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { taka } from '@/shared/api/adapt'
import type { ApiUpdates } from '@/shared/api/types'
import './HiredBanner.css'

/**
 * Which hires this tutor has already acknowledged.
 *
 * Browser storage, deliberately: dismissing a banner is a per-viewer
 * convenience about one screen, not a fact about the arrangement. The
 * arrangement itself lives on Updates and is never dismissed — this only stops
 * the home page repeating news the tutor has read. Losing it (a new device,
 * cleared site data, a private window) costs one banner reappearing, which is
 * the right way for it to fail.
 */
const KEY = 'tuitionbd.dismissedHires'

function readDismissed(): number[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}

function writeDismissed(ids: number[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids))
  } catch {
    /* private mode — the banner simply comes back next time */
  }
}

/** +880 1712 345678, from the 01712345678 the API stores. */
function dialable(phone: string): string {
  return `+880${phone.replace(/^0/, '')}`
}

/**
 * "You have been hired", at the top of the board.
 *
 * A tutor who has just won a tuition opens the app on the board, which is the
 * one screen that has nothing to say about it — the post simply disappears
 * from the list, because a filled tuition is off the board. This is the thing
 * that says so, with the guardian's number and a way to message them, and a
 * cross for when it has been read.
 */
export default function HiredBanner() {
  const [dismissed, setDismissed] = useState<number[]>(readDismissed)

  const load = useCallback(
    (signal: AbortSignal) => api<ApiUpdates>('/updates', { signal, params: { threads: false } }),
    [],
  )
  // Same cache key as the Updates page, so arriving from there costs nothing.
  const updates = useAsync(load, { key: 'updates' })

  const showing = useMemo(
    () => (updates.data?.engagements ?? []).filter((e) => !dismissed.includes(e.bid_id)),
    [updates.data, dismissed],
  )

  function dismiss(bidId: number) {
    const next = [...dismissed, bidId]
    setDismissed(next)
    writeDismissed(next)
  }

  if (showing.length === 0) return null

  return (
    <section className="hired" aria-label="Tuitions you have been hired for">
      {showing.map((e) => (
        <article key={e.bid_id} className="hired__card">
          <span className="hired__mark" aria-hidden="true">
            <Check className="hired__markIcon" />
          </span>

          <div className="hired__text">
            <p className="hired__title">
              You have been hired — {e.post_title}
            </p>
            <p className="hired__meta">
              {taka(e.amount)} a month · {e.other.name}
              {e.other.phone ? (
                <>
                  {' · '}
                  <a className="hired__tel" href={`tel:${dialable(e.other.phone)}`}>
                    <Phone className="hired__telIcon" />
                    {dialable(e.other.phone)}
                  </a>
                </>
              ) : (
                ' · no number on their account yet'
              )}
            </p>
          </div>

          <div className="hired__actions">
            {e.thread_id != null && (
              <Link className="hired__action" to={`/tutor/messages/${e.thread_id}`}>
                <MessageCircle className="hired__actionIcon" />
                Message
                {e.unread > 0 && <span className="hired__unread">{e.unread}</span>}
              </Link>
            )}
            <Link className="hired__action" to={`/tutor/bids?tab=accepted#post-${e.post_id}`}>
              Details
              <ArrowRight className="hired__actionIcon" />
            </Link>
          </div>

          <button
            type="button"
            className="hired__close"
            onClick={() => dismiss(e.bid_id)}
            aria-label="Dismiss this notice"
            title="Dismiss — it stays on Updates"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="m6 6 12 12M18 6 6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </article>
      ))}
    </section>
  )
}
