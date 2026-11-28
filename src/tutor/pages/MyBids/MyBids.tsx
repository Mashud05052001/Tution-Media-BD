import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import EmptyState from '@/shared/components/EmptyState/EmptyState'
import EngagementCard from '@/shared/components/EngagementCard/EngagementCard'
import SkeletonCards from '@/shared/components/ui/Skeleton'
import StatusHero, { type HeroTone } from '@/shared/components/StatusHero/StatusHero'
import { greeting } from '@/shared/components/StatusHero/greeting'
import TuitionCard from '@/tutor/pages/FindTuitions/components/TuitionCard'
import {
  ArrowRight,
  Bookmark,
  Check,
  Clock,
  RotateCcw,
  Search,
  X,
} from '@/shared/components/Icon/Icon'
import { api, ApiError } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { useAuth } from '@/shared/auth/AuthProvider'
import { useRefreshOnNotification } from '@/shared/chrome/NotificationsProvider'
import { useToast } from '@/shared/chrome/useToast'
import { adaptTuition, taka, timeAgo } from '@/shared/api/adapt'
import { classSummary, subjectSummary } from '@/shared/data/tuitions'
import type {
  ApiBid,
  ApiEngagement,
  ApiTuition,
  ApiTutorProfile,
  ApiUpdates,
} from '@/shared/api/types'
import './MyBids.css'

/**
 * Everything a tutor has bid on, and what came of it.
 *
 * The ids are the ones notifications already link to (`?tab=accepted`), so
 * they stay as they are even where the label on screen reads differently.
 */
type Tab = 'pending' | 'accepted' | 'rejected' | 'saved'

const TABS: Tab[] = ['pending', 'accepted', 'rejected', 'saved']

function isTab(value: string | null): value is Tab {
  return (TABS as (string | null)[]).includes(value)
}

const TAB_LABEL: Record<Tab, string> = {
  pending: 'Pending',
  accepted: 'Hired',
  // "Declined" is the word the board card and the guardian use for the same
  // state; "Rejected" was the only place it was called anything else.
  rejected: 'Declined',
  saved: 'Saved',
}

const TAB_HINT: Record<Tab, string> = {
  pending: 'awaiting a decision',
  accepted: 'tuitions won',
  rejected: 'turned down',
  saved: 'bookmarked posts',
}

const TAB_TONE: Record<Tab, HeroTone> = {
  pending: 'blue',
  accepted: 'green',
  rejected: 'slate',
  saved: 'amber',
}

const TAB_ICON: Record<Tab, typeof Clock> = {
  pending: Clock,
  accepted: Check,
  rejected: RotateCcw,
  saved: Bookmark,
}

function TabIcon({ id }: { id: Tab }) {
  const Icon = TAB_ICON[id]
  return <Icon />
}

/** The heading over the list, which says what this tab is for. */
const SECTION_TITLE: Record<Tab, string> = {
  pending: 'Waiting on a guardian',
  accepted: 'Your tuitions',
  rejected: 'Turned down',
  saved: 'Saved for later',
}

interface Row {
  bid: ApiBid
  post: ApiTuition
}

export default function MyBids() {
  const { user } = useAuth()
  const toast = useToast()

  // The tab lives in the URL, so a notification about a decision can open the
  // one it belongs to and a reload stays where it was.
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const fromUrl = params.get('tab')
  const [chosen, setChosen] = useState<Tab>('pending')
  const tab: Tab = isTab(fromUrl) ? fromUrl : chosen

  function selectTab(next: Tab) {
    setChosen(next)
    const copy = new URLSearchParams(params)
    copy.set('tab', next)
    // Replaced, so flipping between tabs does not fill the history stack.
    setParams(copy, { replace: true })
  }

  /**
   * One request for the bids themselves.
   *
   * Each post comes back with this tutor's own bid on it, so there is nothing
   * left to stitch together — filled posts included, since a tutor who was
   * hired still needs to see one.
   */
  const loadPosts = useCallback(
    (signal: AbortSignal) => api<ApiTuition[]>('/bids/mine/posts', { signal }),
    [],
  )
  const posts = useAsync(loadPosts, { key: 'bids:posts' })
  const { reload: reloadPosts } = posts

  /**
   * And one for what an acceptance turned into.
   *
   * `/bids/mine/posts` knows that a bid was accepted; only this knows the
   * thread opened with it, how much of it is unread, and the guardian's
   * number in the shape the card renders.
   */
  const loadUpdates = useCallback(
    (signal: AbortSignal) => api<ApiUpdates>('/updates', { signal, params: { threads: false } }),
    [],
  )
  const updates = useAsync(loadUpdates, { key: 'updates' })
  const { reload: reloadUpdates } = updates

  /**
   * Bookmarks used to be a list of one-line links in a side rail — on a phone,
   * below every bid, where nobody scrolled to. They are a tab now, drawn as
   * the same card the board uses, so a saved post can be bid on from here.
   */
  const loadSaved = useCallback(
    (signal: AbortSignal) => api<ApiTuition[]>('/tuitions/saved', { signal }),
    [],
  )
  const saved = useAsync(loadSaved, { key: 'tuitions:saved' })
  const { mutate: mutateSaved } = saved

  // Subjects and areas drive the green chips on a saved card, as on the board.
  const loadProfile = useCallback(
    (signal: AbortSignal) => api<ApiTutorProfile>('/profiles/tutor', { signal }),
    [],
  )
  const profile = useAsync(loadProfile, { key: 'profile:tutor' })

  // A decision arrives from the guardian's side, so this page has to be told.
  // It used to run a 60s timer of its own, which disagreed with the bell's 45s
  // one — for up to a minute the badge said a bid had been accepted while the
  // row underneath still said pending. Now both move off the same poll.
  const refresh = useCallback(() => {
    reloadPosts()
    reloadUpdates()
  }, [reloadPosts, reloadUpdates])
  useRefreshOnNotification(refresh)

  const rows = useMemo<Row[]>(
    () =>
      (posts.data ?? [])
        .map((post) => ({ bid: post.my_bid, post }))
        .filter((r): r is Row => Boolean(r.bid)),
    [posts.data],
  )

  const buckets = useMemo(() => {
    // Shortlisted belongs with pending: the guardian has shown interest but
    // has not decided, so from this side it is still waiting. It sorts first,
    // because it is the one most likely to move.
    const pending = rows
      .filter((r) => r.bid.status === 'pending' || r.bid.status === 'shortlisted')
      .sort(
        (a, b) =>
          Number(b.bid.status === 'shortlisted') - Number(a.bid.status === 'shortlisted'),
      )
    const rejected = rows.filter((r) => r.bid.status === 'declined')
    return { pending, rejected }
  }, [rows])

  const engagements = updates.data?.engagements ?? []
  const savedRows = saved.data ?? []
  const shortlisted = buckets.pending.filter((r) => r.bid.status === 'shortlisted').length
  const unreadFromGuardians = engagements.reduce((n, e) => n + e.unread, 0)

  const counts: Record<Tab, number> = {
    pending: buckets.pending.length,
    accepted: engagements.length,
    rejected: buckets.rejected.length,
    saved: savedRows.length,
  }

  async function withdraw(bidId: number) {
    // Drop the row at once — the server returns 204, so a refetch would only
    // confirm what is already known. The list is restored if the call fails,
    // and either way the tutor is told: a failure used to put the row back
    // with nothing but a console line to say why.
    const previous = posts.data
    posts.mutate((current) => (current ?? []).filter((p) => p.my_bid?.id !== bidId))
    try {
      await api(`/bids/${bidId}`, { method: 'DELETE' })
      toast('Bid withdrawn')
    } catch (err) {
      if (previous) posts.mutate(previous)
      toast(err instanceof ApiError ? err.message : 'Could not withdraw that bid', 'bad')
    }
  }

  /** Unsaving from this tab takes the card off it; the board's copy follows on its next fetch. */
  const applySaved = useCallback(
    (id: string, isSaved: boolean) => {
      mutateSaved((current) =>
        (current ?? [])
          .map((t) => (String(t.id) === id ? { ...t, saved: isSaved } : t))
          .filter((t) => t.saved),
      )
    },
    [mutateSaved],
  )

  const firstName = user?.full_name?.split(' ')[0] ?? ''

  /**
   * One sentence that says where things stand, so the tutor knows whether
   * anything moved before reading a single row.
   */
  const headline = posts.loading
    ? 'Your bids'
    : unreadFromGuardians > 0
      ? `${unreadFromGuardians} new ${unreadFromGuardians === 1 ? 'message' : 'messages'} from your guardians`
      : shortlisted > 0
        ? `You are shortlisted on ${shortlisted} ${shortlisted === 1 ? 'tuition' : 'tuitions'}`
        : counts.pending > 0
          ? `${counts.pending} ${counts.pending === 1 ? 'bid is' : 'bids are'} waiting on guardians`
          : counts.accepted > 0
            ? `You are teaching ${counts.accepted} ${counts.accepted === 1 ? 'tuition' : 'tuitions'}`
            : 'Find your next tuition'

  const loading =
    tab === 'saved'
      ? saved.loading && savedRows.length === 0
      : posts.loading || (tab === 'accepted' && updates.loading && engagements.length === 0)

  return (
    <main className="page tb">
      <StatusHero
        hello={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        headline={headline}
        action={
          <Link className="btn btn--blue btn--lg" to="/tutor/tuitions">
            <Search />
            Find tuitions
          </Link>
        }
        tiles={TABS.map((id) => ({
          id,
          label: TAB_LABEL[id],
          hint: TAB_HINT[id],
          icon: <TabIcon id={id} />,
          count: counts[id],
          tone: TAB_TONE[id],
          // Something on a hired tuition is waiting to be read.
          pulse: id === 'accepted' && unreadFromGuardians > 0,
        }))}
        active={tab}
        onSelect={selectTab}
        loading={posts.loading}
        label="Bid status"
      />

      <section className="tb__section" aria-live="polite">
        <header className="tb__sectionHead">
          <h2 className="tb__sectionTitle">{SECTION_TITLE[tab]}</h2>
          {tab === 'pending' && shortlisted > 0 && (
            <span className="pill pill--warn">{shortlisted} shortlisted</span>
          )}
        </header>

        {/* Keyed by tab, so switching replays the list's entrance instead of
            swapping every card in place in one frame. */}
        <div key={tab}>
          {loading ? (
            <SkeletonCards count={2} className="tb__grid" />
          ) : tab !== 'saved' && posts.error ? (
            <EmptyState
              title="Could not load your bids"
              body={posts.error}
              actionLabel="Try again"
              onAction={refresh}
            />
          ) : tab === 'accepted' ? (
            <AcceptedTab engagements={engagements} highlight={hash} />
          ) : tab === 'rejected' ? (
            <RejectedTab rows={buckets.rejected} />
          ) : tab === 'saved' ? (
            savedRows.length > 0 ? (
              <div className="tb__grid stagger">
                {savedRows.map((post) => (
                  <TuitionCard
                    key={post.id}
                    tuition={adaptTuition(
                      post,
                      profile.data?.subjects ?? [],
                      profile.data?.areas ?? [],
                    )}
                    raw={post}
                    onSavedChange={applySaved}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Bookmark />}
                title="Nothing saved yet"
                body="Tap the bookmark on any tuition on the board and it waits here until you are ready to bid."
                actionLabel="Browse tuitions"
                actionTo="/tutor/tuitions"
              />
            )
          ) : (
            <PendingTab rows={buckets.pending} onWithdraw={withdraw} />
          )}
        </div>
      </section>
    </main>
  )
}

/* ---------- pending ---------- */

function PendingTab({ rows, onWithdraw }: { rows: Row[]; onWithdraw: (bidId: number) => void }) {
  // Which row is asking "withdraw?". Withdrawing was one tap, with nothing
  // to undo it — including on a bid a guardian had shortlisted.
  const [confirming, setConfirming] = useState<number | null>(null)

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<Clock />}
        title="Nothing waiting on a guardian"
        body="Browse the open tuitions and place a bid — most guardians reply within a day."
        actionLabel="Find tuitions"
        actionTo="/tutor/tuitions"
      />
    )
  }

  return (
    <ul className="tb__grid stagger">
      {rows.map(({ bid, post }) => {
        const others = post.bid_count - 1
        return (
          <BidCard
            key={bid.id}
            bid={bid}
            post={post}
            when={`Placed ${timeAgo(bid.created_at)}`}
            // bid_count includes this tutor's own bid, which is not
            // competition: one bid on the post used to read "1 competing".
            meta={others > 0 ? `${others} other ${others === 1 ? 'bid' : 'bids'}` : 'No other bids yet'}
          >
            {confirming === bid.id ? (
              <div className="bcard__confirm" role="alertdialog" aria-label="Withdraw this bid?">
                <p className="bcard__confirmText">
                  {bid.status === 'shortlisted'
                    ? 'Withdraw? You are shortlisted on this one.'
                    : 'Withdraw this bid? The guardian will no longer see it.'}
                </p>
                <div className="bcard__confirmActions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => setConfirming(null)}
                  >
                    Keep it
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger btn--sm bcard__withdraw"
                    autoFocus
                    onClick={() => {
                      setConfirming(null)
                      onWithdraw(bid.id)
                    }}
                  >
                    Withdraw
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={() => setConfirming(bid.id)}
              >
                <X />
                Withdraw
              </button>
            )}
          </BidCard>
        )
      })}
    </ul>
  )
}

/* ---------- declined ---------- */

function RejectedTab({ rows }: { rows: Row[] }) {
  // Passed as the sheet's background, like the board's cards do, so closing
  // it comes back here instead of landing on the board.
  const location = useLocation()

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<Check />}
        title="No declined bids"
        body="Nothing you bid on has been turned down."
      />
    )
  }

  return (
    <ul className="tb__grid stagger">
      {rows.map(({ bid, post }) => {
        // Declining one bid leaves the post open, and the API lets a tutor bid
        // again — it resets the existing row rather than refusing a second
        // one. A filled post is gone for good, because someone else was hired,
        // and saying so is kinder than a button that answers 409.
        const open = post.status !== 'filled'
        return (
          <BidCard
            key={bid.id}
            bid={bid}
            post={post}
            when={`Turned down ${timeAgo(bid.decided_at ?? bid.created_at)}`}
            meta={`${post.bid_count} ${post.bid_count === 1 ? 'bid' : 'bids'} on this post`}
          >
            {open ? (
              <Link
                className="btn btn--primary btn--sm"
                to={`/tutor/bid/${post.id}`}
                state={{ background: location, post }}
              >
                <RotateCcw />
                Bid again
                {bid.rebid_required && bid.rebid_fee ? ` · ${taka(bid.rebid_fee)}` : ''}
              </Link>
            ) : (
              <span className="bcard__hint">Filled by another tutor</span>
            )}
          </BidCard>
        )
      })}
    </ul>
  )
}

/* ---------- hired ---------- */

function AcceptedTab({
  engagements,
  highlight,
}: {
  engagements: ApiEngagement[]
  /** The location hash, when a notification named one of these posts. */
  highlight: string
}) {
  if (engagements.length === 0) {
    return (
      <EmptyState
        icon={<Check />}
        title="No tuitions yet"
        body="When a guardian accepts your bid it appears here with their phone number and a thread to message them in."
        actionLabel="Find tuitions"
        actionTo="/tutor/tuitions"
      />
    )
  }

  return (
    <div className="tb__engagements stagger">
      {engagements.map((e) => (
        <EngagementCard
          key={e.bid_id}
          engagement={e}
          home="/tutor"
          counterpartLabel="Guardian"
          highlighted={highlight === `#post-${e.post_id}`}
        />
      ))}
    </div>
  )
}

/* ---------- the card the pending and declined tabs share ---------- */

const STATUS_TAG: Record<ApiBid['status'], string> = {
  pending: 'Awaiting decision',
  shortlisted: 'Shortlisted',
  accepted: 'Hired',
  declined: 'Declined',
}

/**
 * One bid, in the same shape as the guardian's post card: the state along the
 * top edge and in a tag, then the post, then what was offered against what
 * they asked for, then the one action.
 */
function BidCard({
  bid,
  post,
  when,
  meta,
  children,
}: {
  bid: ApiBid
  post: ApiTuition
  when: string
  meta: string
  children: React.ReactNode
}) {
  const location = useLocation()
  const students = adaptTuition(post).students
  const delta = bid.amount - post.budget

  return (
    <li id={`post-${post.id}`} className={`bcard bcard--${bid.status}`}>
      <div className="bcard__top">
        <span className="bcard__tag">
          <span className="bcard__tagDot" aria-hidden="true" />
          {STATUS_TAG[bid.status]}
        </span>
        <span className="bcard__when">{when}</span>
      </div>

      <div className="bcard__head">
        <div className="bcard__lede">
          <h3 className="bcard__title">
            {classSummary(students)} · {post.area}
          </h3>
          <p className="bcard__meta">
            {subjectSummary(students)} · {meta}
          </p>
        </div>
        <div className="bcard__price">
          <span className="bcard__amount">{taka(bid.amount)}</span>
          <span className="bcard__per">your bid</span>
        </div>
      </div>

      {bid.message && <p className="bcard__message">{bid.message}</p>}

      <div className="bcard__foot">
        <span
          className={`bcard__delta${delta < 0 ? ' is-under' : delta > 0 ? ' is-over' : ''}`}
        >
          {delta === 0
            ? `Matches ${taka(post.budget)} budget`
            : delta < 0
              ? `${taka(-delta)} under budget`
              : `${taka(delta)} over budget`}
        </span>
        <div className="bcard__actions">
          {/* Opens over this page rather than navigating to the board. */}
          <Link
            className="bcard__view"
            to={`/tutor/bid/${post.id}`}
            state={{ background: location, post }}
          >
            View post <ArrowRight />
          </Link>
          {children}
        </div>
      </div>
    </li>
  )
}
