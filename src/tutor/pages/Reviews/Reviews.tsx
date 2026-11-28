import { useCallback, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { initialsOf } from '@/shared/api/adapt'
import { Star } from '@/shared/components/Icon/Icon'
import EmptyState from '@/shared/components/EmptyState/EmptyState'
import PageHeader from '@/shared/components/ui/PageHeader'
import SkeletonCards from '@/shared/components/ui/Skeleton'
import type { ApiReview } from '@/shared/api/types'
import './Reviews.css'

type Filter = 'all' | 'comments' | 1 | 2 | 3 | 4 | 5

const WORDS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very good',
  5: 'Excellent',
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function Stars({ value, label }: { value: number; label?: string }) {
  return (
    <span className="rvw__stars" role="img" aria-label={label ?? `${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} filled={n <= Math.round(value)} />
      ))}
    </span>
  )
}

/**
 * What guardians have said about the signed-in tutor.
 *
 * The API returns them newest first and already scoped to this tutor, so the
 * page only summarises: the average and the spread are worked out from the
 * list itself, which keeps the headline and the cards beneath it from ever
 * disagreeing while the profile's cached rating catches up.
 */
export default function Reviews() {
  const { hash } = useLocation()
  const [filter, setFilter] = useState<Filter>('all')

  const load = useCallback(
    (signal: AbortSignal) => api<ApiReview[]>('/profiles/tutor/reviews', { signal }),
    [],
  )
  const reviews = useAsync(load, { key: 'reviews:tutor' })
  const list = useMemo(() => reviews.data ?? [], [reviews.data])

  const summary = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    let total = 0
    for (const r of list) {
      counts[r.rating] = (counts[r.rating] ?? 0) + 1
      total += r.rating
    }
    return {
      counts,
      average: list.length ? total / list.length : 0,
      withComments: list.filter((r) => r.comment?.trim()).length,
    }
  }, [list])

  const shown = useMemo(() => {
    if (filter === 'all') return list
    if (filter === 'comments') return list.filter((r) => r.comment?.trim())
    return list.filter((r) => r.rating === filter)
  }, [list, filter])

  // A notification links to `#post-<id>`; keep the filter wide enough that
  // the review it points at is on the page to be scrolled to.
  const target = hash.startsWith('#post-') ? hash.slice(1) : null

  const header = (
    <PageHeader
      title="Your reviews"
      subtitle="What guardians said after hiring you."
      back={{ to: '/tutor/profile', label: 'Your profile' }}
    />
  )

  if (reviews.loading) {
    return (
      <main className="page rvw">
        {header}
        <SkeletonCards count={3} />
      </main>
    )
  }

  if (reviews.error && !reviews.data) {
    return (
      <main className="page rvw">
        {header}
        <EmptyState
          title="Could not load your reviews"
          body={reviews.error}
          actionLabel="Try again"
          onAction={reviews.reload}
        />
      </main>
    )
  }

  if (list.length === 0) {
    return (
      <main className="page rvw">
        {header}
        <EmptyState
          icon={<Star />}
          title="No reviews yet"
          body="Once a guardian hires you, they can rate the tuition. Their rating and comments will appear here."
          actionLabel="Find tuitions"
          actionTo="/tutor/tuitions"
        />
      </main>
    )
  }

  const max = Math.max(...Object.values(summary.counts), 1)

  return (
    <main className="page rvw">
      {header}

      <section className="rvw__summary" aria-label="Rating summary">
        <div className="rvw__score">
          <p className="rvw__avg">{summary.average.toFixed(1)}</p>
          <Stars value={summary.average} label={`Average ${summary.average.toFixed(1)} out of 5`} />
          <p className="rvw__count">
            {list.length} {list.length === 1 ? 'review' : 'reviews'}
          </p>
        </div>

        <ul className="rvw__bars">
          {[5, 4, 3, 2, 1].map((n) => {
            const count = summary.counts[n]
            const active = filter === n
            return (
              <li key={n}>
                <button
                  type="button"
                  className={`rvw__bar${active ? ' is-active' : ''}`}
                  onClick={() => setFilter(active ? 'all' : (n as Filter))}
                  disabled={count === 0}
                  aria-pressed={active}
                  aria-label={`${n} star: ${count} ${count === 1 ? 'review' : 'reviews'}`}
                >
                  <span className="rvw__barLabel">
                    {n} <Star filled />
                  </span>
                  <span className="rvw__barTrack" aria-hidden="true">
                    <span
                      className="rvw__barFill"
                      style={{ width: `${(count / max) * 100}%` }}
                    />
                  </span>
                  <span className="rvw__barCount">{count}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="rvw__filters" role="group" aria-label="Filter reviews">
        <button
          type="button"
          className={`rvw__chip${filter === 'all' ? ' is-active' : ''}`}
          aria-pressed={filter === 'all'}
          onClick={() => setFilter('all')}
        >
          All <span>{list.length}</span>
        </button>
        <button
          type="button"
          className={`rvw__chip${filter === 'comments' ? ' is-active' : ''}`}
          aria-pressed={filter === 'comments'}
          onClick={() => setFilter('comments')}
          disabled={summary.withComments === 0}
        >
          With comments <span>{summary.withComments}</span>
        </button>
        {typeof filter === 'number' && (
          <button
            type="button"
            className="rvw__chip is-active"
            aria-pressed="true"
            onClick={() => setFilter('all')}
          >
            {filter} stars only ×
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="rvw__none">No reviews match this filter.</p>
      ) : (
        <ul className="rvw__list stagger">
          {shown.map((r) => {
            const name = r.guardian_name?.trim() || 'A guardian'
            const id = `post-${r.post_id}`
            return (
              <li
                key={r.id}
                id={id}
                className={`rvw__card${target === id ? ' is-target' : ''}`}
              >
                <div className="rvw__cardHead">
                  <span className="rvw__avatar" aria-hidden="true">
                    {r.guardian_name ? initialsOf(r.guardian_name) : 'G'}
                  </span>
                  <div className="rvw__who">
                    <p className="rvw__name">{name}</p>
                    <p className="rvw__date">
                      {shortDate(r.created_at)}
                      {r.updated_at && r.updated_at !== r.created_at && ' · Edited'}
                    </p>
                  </div>
                  <div className="rvw__rating">
                    <Stars value={r.rating} />
                    <span className="rvw__word">{WORDS[r.rating]}</span>
                  </div>
                </div>
                {r.comment?.trim() ? (
                  <p className="rvw__comment">{r.comment}</p>
                ) : (
                  <p className="rvw__comment rvw__comment--empty">No comment left.</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
