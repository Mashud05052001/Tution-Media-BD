import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import TutorBidCard from './components/TutorBidCard'
import EmptyState from '@/shared/components/EmptyState/EmptyState'
import SkeletonCards from '@/shared/components/ui/Skeleton'
import { ArrowLeft, ArrowRight, Check, Clock, Lock, MapPin } from '@/shared/components/Icon/Icon'
import { api, ApiError } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { useRefreshOnNotification } from '@/shared/chrome/NotificationsProvider'
import { useToast } from '@/shared/chrome/useToast'
import { adaptTuition, adaptTutorBid, taka } from '@/shared/api/adapt'
import { subjectSummary } from '@/shared/data/tuitions'
import ShareButton from '@/shared/components/ShareButton/ShareButton'
import { tuitionShareText, tuitionShareUrl } from '@/shared/components/ShareButton/shareText'
import type { ApiBidStatus, ApiBidWithTutor, ApiThread, ApiTuition } from '@/shared/api/types'
import './TuitionBids.css'

type Decision = 'accept' | 'shortlist' | 'decline'

type Filter = 'all' | 'shortlisted' | 'pending' | 'declined'

type Sort = 'best' | 'price' | 'rating' | 'experience'

const SORT_LABEL: Record<Sort, string> = {
  best: 'Suggested',
  price: 'Lowest fee',
  rating: 'Highest rated',
  experience: 'Most experienced',
}

/**
 * Where a bid sits under "Suggested": the one you hired, then the ones you
 * are considering, then the undecided, and the ones you turned down last.
 */
const STATUS_ORDER: Record<ApiBidStatus, number> = {
  accepted: 0,
  shortlisted: 1,
  pending: 2,
  declined: 3,
}

const SORTERS: Record<Sort, (a: ApiBidWithTutor, b: ApiBidWithTutor) => number> = {
  best: (a, b) =>
    STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
    (b.tutor.rating ?? 0) - (a.tutor.rating ?? 0) ||
    a.amount - b.amount,
  price: (a, b) => a.amount - b.amount,
  rating: (a, b) =>
    (b.tutor.rating ?? -1) - (a.tutor.rating ?? -1) || b.tutor.review_count - a.tutor.review_count,
  experience: (a, b) => (b.tutor.experience_years ?? -1) - (a.tutor.experience_years ?? -1),
}

export default function TuitionBids() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('best')

  // Keyed, so opening a post from My Tuitions a second time paints at once.
  // The post key is shared with the tutor's bid sheet: same record, same shape.
  const loadPost = useCallback(
    (signal: AbortSignal) => api<ApiTuition>(`/tuitions/${id}`, { signal }),
    [id],
  )
  const post = useAsync(loadPost, { enabled: Boolean(id), key: `tuition:${id}` })

  const loadBids = useCallback(
    (signal: AbortSignal) => api<ApiBidWithTutor[]>(`/tuitions/${id}/bids`, { signal }),
    [id],
  )
  const bids = useAsync(loadBids, { enabled: Boolean(id), key: `tuition-bids:${id}` })

  // A guardian sits on this page while bids come in. Both lists move together
  // because a new bid changes the count on the post as well as the list.
  const { reload: reloadBids } = bids
  const { reload: reloadPost } = post
  const refresh = useCallback(() => {
    reloadBids()
    reloadPost()
  }, [reloadBids, reloadPost])
  useRefreshOnNotification(refresh)

  const view = useMemo(() => (post.data ? adaptTuition(post.data) : null), [post.data])
  const budget = post.data?.budget ?? 0

  const all = useMemo(() => bids.data ?? [], [bids.data])

  /** The numbers worth comparing offers by, before reading a single card. */
  const stats = useMemo(() => {
    const live = all.filter((b) => b.status !== 'declined')
    const pool = live.length > 0 ? live : all
    if (pool.length === 0) return null
    const amounts = pool.map((b) => b.amount)
    return {
      lowest: Math.min(...amounts),
      average: Math.round(amounts.reduce((n, a) => n + a, 0) / amounts.length),
    }
  }, [all])

  const counts: Record<Filter, number> = {
    all: all.length,
    shortlisted: all.filter((b) => b.status === 'shortlisted' || b.status === 'accepted').length,
    pending: all.filter((b) => b.status === 'pending').length,
    declined: all.filter((b) => b.status === 'declined').length,
  }

  const rows = useMemo(() => {
    const kept = all.filter((b) =>
      filter === 'all'
        ? true
        : filter === 'shortlisted'
          ? b.status === 'shortlisted' || b.status === 'accepted'
          : b.status === filter,
    )
    return [...kept].sort(SORTERS[sort]).map((b) => adaptTutorBid(b, budget))
  }, [all, filter, sort, budget])

  const hired = all.find((b) => b.status === 'accepted')

  /**
   * Open the thread with one bidder and go to it.
   *
   * The endpoint is idempotent — it returns the existing thread if there is
   * one — so this is the same call whether it is the first message or the
   * fiftieth, and the guardian never has to find the thread themselves.
   */
  async function message(tutorId: number) {
    setError(null)
    setBusy(true)
    try {
      const thread = await api<ApiThread>('/chat/threads', {
        method: 'POST',
        body: { post_id: Number(id), tutor_id: tutorId },
      })
      navigate(`/guardian/messages/${thread.id}`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not open that conversation')
      setBusy(false)
    }
  }

  /** What each decision did, said once it has. */
  const DONE: Record<Decision, (name: string) => string> = {
    accept: (name) => `You accepted ${name}. Their number is on the card.`,
    shortlist: (name) => `${name} is shortlisted — you can message them now`,
    decline: (name) => `Declined ${name}`,
  }

  async function decide(bidId: string, action: Decision, name: string) {
    setError(null)
    setBusy(true)
    try {
      await api(`/bids/${bidId}/${action}`, { method: 'POST' })
      toast(DONE[action](name.split(' ')[0]))
      bids.reload()
      post.reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server')
    } finally {
      setBusy(false)
    }
  }

  const back = (
    <Link className="gbids__back" to="/guardian/tuitions">
      <ArrowLeft />
      All tuitions
    </Link>
  )

  if (post.loading) {
    return (
      <main className="page">
        {back}
        <div className="gbids__heroSkel skel" aria-hidden="true" />
        <SkeletonCards count={2} className="gbids__list" />
      </main>
    )
  }

  if (post.error || !view || !post.data) {
    return (
      <main className="page">
        <EmptyState
          title="Could not load this tuition"
          body={post.error ?? 'It may have been removed.'}
          actionLabel="Back to my tuitions"
          actionTo="/guardian/tuitions"
        />
      </main>
    )
  }

  const filled = post.data.status === 'filled'
  const filters = (['all', 'shortlisted', 'pending', 'declined'] as const).filter(
    // "All" always; the others only once there is something to narrow to.
    (f) => f === 'all' || counts[f] > 0,
  )

  return (
    <main className="page">
      {back}

      <section className="gbids__hero">
        <div className="gbids__heroTop">
          <span className={`gbids__status${filled ? ' is-filled' : ''}`}>
            <span className="gbids__statusDot" aria-hidden="true" />
            {filled ? 'Tutor hired' : all.length > 0 ? 'Reviewing bids' : 'Open for bids'}
          </span>
          <div className="gbids__heroAside">
            <span className="gbids__code">
              {view.code} · posted {view.postedLabel}
            </span>
            {/* More tutors see it, more bids arrive — worth offering while
                the post is still open, pointless once someone is hired. */}
            {!filled && (
              <ShareButton
                labelled
                className="gbids__share"
                url={tuitionShareUrl(view.id)}
                title={`${view.students.map((s) => s.classLabel).join(' + ')} tuition in ${view.area}`}
                text={tuitionShareText({
                  classes: view.students.map((s) => s.classLabel),
                  subjects: [...new Set(view.students.flatMap((s) => s.subjects))],
                  area: view.area,
                  days: view.days.length,
                  money: taka(budget),
                  code: view.code,
                })}
              />
            )}
          </div>
        </div>

        <h1 className="gbids__title">
          {view.students.map((s) => s.classLabel).join(' + ')}
          <span className="gbids__titleArea"> in {view.area}</span>
        </h1>
        <p className="gbids__subjects">{subjectSummary(view.students)}</p>

        <div className="gbids__meta">
          <span>
            <Clock />
            {view.days.join(', ')} · {view.duration} ·{' '}
            <span className="gbids__time">{view.timeOfDay}</span>
          </span>
          <span>
            <MapPin />
            {view.address}
          </span>
        </div>

        <dl className="gbids__stats">
          <div className="gbids__stat">
            <dt>Your budget</dt>
            <dd>{taka(budget)}</dd>
          </div>
          <div className="gbids__stat">
            <dt>Bids</dt>
            <dd>{bids.loading ? '–' : all.length}</dd>
          </div>
          <div className="gbids__stat">
            <dt>Lowest offer</dt>
            <dd className={stats && stats.lowest <= budget ? 'is-good' : undefined}>
              {stats ? taka(stats.lowest) : '–'}
            </dd>
          </div>
          <div className="gbids__stat">
            <dt>Average offer</dt>
            <dd>{stats ? taka(stats.average) : '–'}</dd>
          </div>
        </dl>
      </section>

      {/* Once someone is hired, the useful thing is reaching them — which is
          on the Hired tab, with their number and the open thread. */}
      {filled && hired && (
        <Link
          className="gbids__hired"
          to={`/guardian/tuitions?tab=hired#post-${post.data.id}`}
        >
          <span className="gbids__hiredIcon" aria-hidden="true">
            <Check />
          </span>
          <span className="gbids__hiredText">
            <strong>You hired {hired.tutor.name}.</strong> Their number and your chat are
            under Hired.
          </span>
          <ArrowRight className="gbids__hiredArrow" />
        </Link>
      )}

      {all.length > 0 && (
        <div className="gbids__toolbar">
          <div className="gbids__filters" role="group" aria-label="Show bids">
            {filters.map((f) => (
              <button
                key={f}
                type="button"
                className={`gbids__filter${filter === f ? ' is-on' : ''}`}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f === 'all'
                  ? 'All'
                  : f === 'shortlisted'
                    ? 'Shortlisted'
                    : f === 'pending'
                      ? 'Undecided'
                      : 'Declined'}
                <span className="gbids__filterCount">{counts[f]}</span>
              </button>
            ))}
          </div>

          <label className="gbids__sort">
            <span className="gbids__sortLabel">Sort</span>
            <select
              className="gbids__sortSelect"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              {(Object.keys(SORT_LABEL) as Sort[]).map((s) => (
                <option key={s} value={s}>
                  {SORT_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {error && (
        <p className="gbids__error" role="alert">
          {error}
        </p>
      )}

      {bids.loading ? (
        <SkeletonCards count={2} className="gbids__list" />
      ) : rows.length > 0 ? (
        <div className="gbids__list stagger" key={`${filter}-${sort}`}>
          {rows.map((bid) => (
            <TutorBidCard
              key={bid.id}
              bid={bid}
              busy={busy}
              onAccept={() => decide(bid.id, 'accept', bid.name)}
              onShortlist={() => decide(bid.id, 'shortlist', bid.name)}
              onDecline={() => decide(bid.id, 'decline', bid.name)}
              othersLive={Math.max(0, all.length - counts.declined - 1)}
              onMessage={() => message(bid.tutorId)}
            />
          ))}
        </div>
      ) : all.length > 0 ? (
        <EmptyState
          title="No bids in this view"
          body="Switch back to All to see every tutor who bid on this post."
        />
      ) : (
        <EmptyState
          icon={<Clock />}
          title="No bids yet"
          body="Tutors usually start bidding within an hour. You will be notified the moment one arrives."
        />
      )}

      <p className="gbids__privacy">
        <Lock />
        Shortlist a tutor to open a chat with them. Your number is shared only with the one
        you accept.
      </p>
    </main>
  )
}
