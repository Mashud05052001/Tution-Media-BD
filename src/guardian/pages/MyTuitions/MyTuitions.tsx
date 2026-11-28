import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import PostedTuitionCard from './components/PostedTuitionCard'
import EmptyState from '@/shared/components/EmptyState/EmptyState'
import EngagementCard from '@/shared/components/EngagementCard/EngagementCard'
import SkeletonCards from '@/shared/components/ui/Skeleton'
import StatusHero, { type HeroTone } from '@/shared/components/StatusHero/StatusHero'
import { greeting } from '@/shared/components/StatusHero/greeting'
import { Bell, Check, Clock, Plus } from '@/shared/components/Icon/Icon'
import { api } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { adaptPostedTuition } from '@/shared/api/adapt'
import { useAuth } from '@/shared/auth/AuthProvider'
import { useRefreshOnNotification } from '@/shared/chrome/NotificationsProvider'
import type { ApiTuition, ApiUpdates } from '@/shared/api/types'
import './MyTuitions.css'

/**
 * One screen for everything a guardian has posted.
 *
 * It used to be two. `/guardian/tuitions` listed the posts and
 * `/guardian/updates` held the arrangements, so the post you filled lived on
 * one page and the tutor you filled it with lived on another — and a hired
 * post was a small grey pill in a flat list of every other post, which is no
 * way to answer "which of my tuitions was accepted". The tutor's side was
 * consolidated into Pending / Rejected / Accepted for exactly this reason;
 * this is the same move on the other half of the app.
 *
 * The tabs are the three states a guardian is ever in, in the order they care
 * about them: something is waiting on me, something is waiting on tutors, and
 * something is settled.
 */
type Tab = 'needsYou' | 'waiting' | 'hired'

const TABS: Tab[] = ['needsYou', 'waiting', 'hired']

function isTab(value: string | null): value is Tab {
  return value === 'needsYou' || value === 'waiting' || value === 'hired'
}

const TAB_LABEL: Record<Tab, string> = {
  needsYou: 'Needs you',
  waiting: 'Waiting',
  hired: 'Hired',
}

/** What each count means, under the number on its tile. */
const TAB_HINT: Record<Tab, string> = {
  needsYou: 'posts with bids',
  waiting: 'still collecting',
  hired: 'tutors hired',
}

const TAB_ICON: Record<Tab, typeof Bell> = {
  needsYou: Bell,
  waiting: Clock,
  hired: Check,
}

function TabIcon({ id }: { id: Tab }) {
  const Icon = TAB_ICON[id]
  return <Icon />
}

const TAB_TONE: Record<Tab, HeroTone> = {
  needsYou: 'amber',
  waiting: 'blue',
  hired: 'green',
}

/** The heading over the list, which says what this tab is for. */
const SECTION_TITLE: Record<Tab, string> = {
  needsYou: 'Ready for your decision',
  waiting: 'Live and collecting bids',
  hired: 'Your tutors',
}

export default function MyTuitions() {
  const { user } = useAuth()

  // The tab lives in the URL, so a notification about a decision can open the
  // one it belongs to and a reload stays where it was.
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const fromUrl = params.get('tab')
  const [chosen, setChosen] = useState<Tab>('needsYou')
  const tab: Tab = isTab(fromUrl) ? fromUrl : chosen

  function selectTab(next: Tab) {
    setChosen(next)
    const copy = new URLSearchParams(params)
    copy.set('tab', next)
    // Replaced, so flipping between tabs does not fill the history stack.
    setParams(copy, { replace: true })
  }

  const loadPosts = useCallback(
    (signal: AbortSignal) => api<ApiTuition[]>('/tuitions/mine', { signal }),
    [],
  )
  const posts = useAsync(loadPosts, { key: 'tuitions:mine' })
  const { reload: reloadPosts } = posts

  /**
   * And one for what an acceptance turned into.
   *
   * `/tuitions/mine` knows a post was filled; only this knows which tutor
   * filled it, their number, and the thread already open with them. Same
   * cache key the tutor's Accepted tab reads.
   */
  const loadUpdates = useCallback(
    (signal: AbortSignal) => api<ApiUpdates>('/updates', { signal, params: { threads: false } }),
    [],
  )
  const updates = useAsync(loadUpdates, { key: 'updates' })
  const { reload: reloadUpdates, data: updatesData, mutate: mutateUpdates } = updates

  // A bid arrives from the tutor's side, so this page has to be told.
  const refresh = useCallback(() => {
    reloadPosts()
    reloadUpdates()
  }, [reloadPosts, reloadUpdates])
  useRefreshOnNotification(refresh)

  const buckets = useMemo(() => {
    const rows = posts.data ?? []
    return {
      // Bids in, nobody ruled on them. The only thing actually waiting on the
      // guardian, which is why it leads.
      needsYou: rows.filter((p) => p.status !== 'filled' && p.bid_count > 0),
      // Posted, nothing in yet. Nothing to do but wait.
      waiting: rows.filter((p) => p.status !== 'filled' && p.bid_count === 0),
    }
  }, [posts.data])

  const engagements = updatesData?.engagements ?? []

  const counts: Record<Tab, number> = {
    needsYou: buckets.needsYou.length,
    waiting: buckets.waiting.length,
    hired: engagements.length,
  }

  /**
   * Keep a just-saved rating on screen without a refetch.
   *
   * The PUT answers with the review, so the page already knows the outcome.
   * Written through to the same cache key the tutor's Accepted tab reads, so
   * it is not stale over there either.
   */
  const applyRating = useCallback(
    (postId: number) => (rating: number, comment: string | null) => {
      const current = updatesData
      if (!current) return
      mutateUpdates({
        ...current,
        engagements: current.engagements.map((e) =>
          e.post_id === postId ? { ...e, my_rating: rating, my_rating_comment: comment } : e,
        ),
      })
    },
    [updatesData, mutateUpdates],
  )

  const loading = posts.loading || (tab === 'hired' && updates.loading && engagements.length === 0)
  const firstName = user?.full_name?.split(' ')[0] ?? ''

  /**
   * One sentence that says where things stand, so the guardian knows whether
   * to act before reading a single card.
   */
  const bidsWaiting = buckets.needsYou.reduce((n, p) => n + p.bid_count, 0)
  const headline = posts.loading
    ? 'Your tuitions'
    : bidsWaiting > 0
      ? `${bidsWaiting} ${bidsWaiting === 1 ? 'bid is' : 'bids are'} waiting for you`
      : counts.waiting > 0
        ? `Your ${counts.waiting === 1 ? 'post is' : 'posts are'} live — tutors are looking`
        : counts.hired > 0
          ? 'All settled. Your tutors are hired.'
          : 'Find the right tutor for your child'


  return (
    <main className="page gt">
      <StatusHero
        hello={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        headline={headline}
        action={
          <Link className="btn btn--accent btn--lg" to="/guardian/post">
            <Plus />
            Post a tuition
          </Link>
        }
        tiles={TABS.map((id) => ({
          id,
          label: TAB_LABEL[id],
          hint: TAB_HINT[id],
          icon: <TabIcon id={id} />,
          count: counts[id],
          tone: TAB_TONE[id],
          pulse: id === 'needsYou',
        }))}
        active={tab}
        onSelect={selectTab}
        loading={posts.loading}
        label="Tuition status"
      />

      <section className="gt__section" aria-live="polite">
        <header className="gt__sectionHead">
          <h2 className="gt__sectionTitle">{SECTION_TITLE[tab]}</h2>
        </header>

        {/* Keyed by tab, so switching replays the list's entrance instead of
            swapping every card in place in one frame. */}
        <div key={tab}>
          {loading ? (
            <SkeletonCards count={2} className="gt__grid" />
          ) : posts.error ? (
            <EmptyState title="Could not load your tuitions" body={posts.error} />
          ) : tab === 'hired' ? (
            engagements.length > 0 ? (
              <div className="gt__engagements stagger">
                {engagements.map((e) => (
                  <EngagementCard
                    key={e.bid_id}
                    engagement={e}
                    home="/guardian"
                    counterpartLabel="Tutor"
                    highlighted={hash === `#post-${e.post_id}`}
                    onRated={applyRating(e.post_id)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Check />}
                title="No tutor hired yet"
                body="When you accept a bid it appears here with the tutor's number and a thread to message them in."
              />
            )
          ) : tab === 'waiting' ? (
            buckets.waiting.length > 0 ? (
              <div className="gt__grid stagger">
                {buckets.waiting.map((p) => (
                  <PostedTuitionCard key={p.id} post={adaptPostedTuition(p)} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Clock />}
                title="Nothing waiting on tutors"
                body={
                  counts.needsYou > 0
                    ? 'Every post you have up has bids on it. They are under Needs you.'
                    : 'Post a tuition and it will sit here until the first bid arrives.'
                }
              />
            )
          ) : buckets.needsYou.length > 0 ? (
            <div className="gt__grid stagger">
              {buckets.needsYou.map((p) => (
                <PostedTuitionCard key={p.id} post={adaptPostedTuition(p)} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Bell />}
              title="Nothing needs you right now"
              body={
                counts.waiting + counts.hired > 0
                  ? 'No new bids to rule on. Posts still collecting bids are under Waiting.'
                  : 'Describe what your child needs and verified tutors in your area will start bidding.'
              }
              actionLabel={counts.waiting + counts.hired > 0 ? undefined : 'Post a tuition'}
              actionTo={counts.waiting + counts.hired > 0 ? undefined : '/guardian/post'}
            />
          )}
        </div>
      </section>
    </main>
  )
}
