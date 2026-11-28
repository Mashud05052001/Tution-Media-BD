import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import FilterPanel from './components/FilterPanel'
import TuitionCard from './components/TuitionCard'
import EmptyState from '@/shared/components/EmptyState/EmptyState'
import HiredBanner from '@/shared/components/HiredBanner/HiredBanner'
import SkeletonCards from '@/shared/components/ui/Skeleton'
import { greeting } from '@/shared/components/StatusHero/greeting'
import { ArrowRight, Filter, Search, Star, X } from '@/shared/components/Icon/Icon'
import { api, ApiError } from '@/shared/api/client'
import { useAsync, useDebounced } from '@/shared/api/hooks'
import { useAuth } from '@/shared/auth/AuthProvider'
import { CURRICULA, TIMES } from '@/shared/data/tuitions'
import { useRefreshOnNotification } from '@/shared/chrome/NotificationsProvider'
import { useToast } from '@/shared/chrome/useToast'
import { adaptTuition } from '@/shared/api/adapt'
import type { ApiTuition, ApiTutorProfile } from '@/shared/api/types'
import './FindTuitions.css'

export interface BoardFilters {
  areas: string[]
  curricula: string[]
  timeOfDay: string
  minBudget: number
  q: string
  /** Drop posts this tutor has already bid on, including declined ones. */
  hideBidden: boolean
  sort: string
}

/** How many posts one request brings back. */
const PAGE = 30

const EMPTY: BoardFilters = {
  areas: [],
  curricula: [],
  timeOfDay: '',
  minBudget: 0,
  q: '',
  hideBidden: false,
  sort: 'newest',
}

/** One applied filter, as a chip that takes itself off when tapped. */
interface Applied {
  key: string
  label: string
  remove: (f: BoardFilters) => BoardFilters
}

/**
 * Everything narrowing the board, spelled out.
 *
 * On a phone the filters live in a drawer, so once it was closed nothing on
 * screen said the list was filtered at all — a short board read as a quiet
 * marketplace. These sit under the search box on every screen size and each
 * one comes off with a tap.
 */
function appliedFilters(f: BoardFilters): Applied[] {
  const out: Applied[] = []
  if (f.q.trim()) {
    out.push({ key: 'q', label: `“${f.q.trim()}”`, remove: (x) => ({ ...x, q: '' }) })
  }
  for (const area of f.areas) {
    out.push({
      key: `area:${area}`,
      label: area,
      remove: (x) => ({ ...x, areas: x.areas.filter((a) => a !== area) }),
    })
  }
  for (const id of f.curricula) {
    out.push({
      key: `cur:${id}`,
      label: CURRICULA.find((c) => c.id === id)?.label ?? id,
      remove: (x) => ({ ...x, curricula: x.curricula.filter((c) => c !== id) }),
    })
  }
  if (f.timeOfDay) {
    out.push({
      key: 'time',
      label: TIMES.find((t) => t.id === f.timeOfDay)?.label ?? f.timeOfDay,
      remove: (x) => ({ ...x, timeOfDay: '' }),
    })
  }
  if (f.minBudget > 0) {
    out.push({
      key: 'budget',
      label: `৳${f.minBudget.toLocaleString('en-US')}+`,
      remove: (x) => ({ ...x, minBudget: 0 }),
    })
  }
  if (f.hideBidden) {
    out.push({ key: 'bidden', label: 'Not bid on', remove: (x) => ({ ...x, hideBidden: false }) })
  }
  return out
}

export default function FindTuitions() {
  const { user } = useAuth()
  const [filters, setFilters] = useState<BoardFilters>(EMPTY)
  const [drawerOpen, setDrawerOpen] = useState(false)

  /**
   * Behave like a drawer: Escape closes it, and the board behind it stays put
   * while the filters scroll.
   */
  useEffect(() => {
    if (!drawerOpen) return
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
    }
  }, [drawerOpen])

  // The tutor's own subjects and areas drive the green chips and the
  // "Matches you" badge — the API does not compute those, they are per viewer.
  const loadProfile = useCallback(
    (signal: AbortSignal) => api<ApiTutorProfile>('/profiles/tutor', { signal }),
    [],
  )
  const profile = useAsync(loadProfile, { key: 'profile:tutor' })

  // Only the typed query is debounced. Clicking a filter is a single, decided
  // action and should fetch at once; typing is not, and firing a board request
  // per keystroke made the search box the slowest thing on the page.
  const q = useDebounced(filters.q.trim(), 300)

  // Depends on the individual filter values rather than the `filters` object,
  // so a state update that leaves them unchanged — a keystroke that the
  // debounce has not released yet — does not restart the fetch.
  const { areas, curricula, timeOfDay, minBudget, hideBidden, sort } = filters
  const params = useMemo(
    () => ({
      area: areas,
      curriculum: curricula,
      time_of_day: timeOfDay || undefined,
      min_budget: minBudget || undefined,
      q: q || undefined,
      hide_bidden: hideBidden || undefined,
      sort,
    }),
    [areas, curricula, timeOfDay, minBudget, q, hideBidden, sort],
  )
  const boardKey = `board:${JSON.stringify(params)}`
  const loadBoard = useCallback(
    (signal: AbortSignal) =>
      api<ApiTuition[]>('/tuitions', { signal, params: { ...params, limit: PAGE } }),
    [params],
  )
  const board = useAsync(loadBoard, { key: boardKey })
  const { mutate: mutateBoard, reload: reloadBoard } = board

  /**
   * Pages after the first.
   *
   * The board asked for thirty posts and had no way to ask for more, so once
   * the marketplace passed thirty open tuitions the older ones were simply
   * unreachable. Later pages are kept apart from the first, which stays on
   * the shared cache and the bell-driven refresh, and are tagged with the
   * filters they were fetched for, so changing a filter drops them.
   */
  const toast = useToast()
  const [more, setMore] = useState<{ key: string; rows: ApiTuition[]; done: boolean }>({
    key: '',
    rows: [],
    done: false,
  })
  const [loadingMore, setLoadingMore] = useState(false)
  const extra = useMemo(() => (more.key === boardKey ? more.rows : []), [more, boardKey])
  const firstPage = board.data ?? []
  const canLoadMore =
    firstPage.length === PAGE && !(more.key === boardKey && more.done) && !board.loading

  async function loadMore() {
    setLoadingMore(true)
    try {
      const next = await api<ApiTuition[]>('/tuitions', {
        params: { ...params, limit: PAGE, offset: firstPage.length + extra.length },
      })
      setMore({ key: boardKey, rows: [...extra, ...next], done: next.length < PAGE })
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not load more tuitions', 'bad')
    } finally {
      setLoadingMore(false)
    }
  }

  // A decision on one of this tutor's bids happens on the guardian's screen,
  // so the card here has no way to notice. Until this, the bell would say a
  // bid had been accepted while the card under it still read "Bid placed",
  // and nothing on this page ever corrected it.
  useRefreshOnNotification(reloadBoard)

  /**
   * Reflect a toggled bookmark in place.
   *
   * The server answers 204 with no body, so there is nothing to read back and
   * nothing to reconcile — refetching all thirty cards to repaint one star was
   * pure latency. TuitionCard reports what it set, and only that card changes.
   */
  const applySaved = useCallback(
    (id: string, saved: boolean) => {
      // The card carries the adapted string id; the cached rows are the raw
      // API shape, whose id is a number.
      const flip = (t: ApiTuition) => (String(t.id) === id ? { ...t, saved } : t)
      mutateBoard((current) => (current ?? []).map(flip))
      setMore((m) => ({ ...m, rows: m.rows.map(flip) }))
    },
    [mutateBoard],
  )

  /**
   * Each row as both shapes.
   *
   * The card renders the adapted one; it hands the raw one to the bid sheet
   * through the link, so opening a bid paints from what the board already has
   * instead of waiting on a fetch for a record that is right here.
   */
  const rows = useMemo(() => {
    // A post can shift from page one to page two between requests when a new
    // one is published, so the same id may arrive twice; the first wins.
    const seen = new Set<number>()
    return [...(board.data ?? []), ...extra]
      .filter((raw) => (seen.has(raw.id) ? false : (seen.add(raw.id), true)))
      .map((raw) => ({
        raw,
        view: adaptTuition(raw, profile.data?.subjects ?? [], profile.data?.areas ?? []),
      }))
  }, [board.data, extra, profile.data])

  const activeCount =
    filters.areas.length +
    filters.curricula.length +
    (filters.timeOfDay ? 1 : 0) +
    (filters.minBudget > 0 ? 1 : 0) +
    (filters.q.trim() ? 1 : 0) +
    (filters.hideBidden ? 1 : 0)

  /**
   * Whether the teaching profile still has gaps worth filling.
   *
   * Only these four change anything: subjects and areas drive the match
   * highlighting on this board, and the institution and years are what a
   * guardian actually reads on a bid. The rest of the setup form is optional,
   * so counting it would push a tutor whose profile is already fine back into
   * a form with nothing to do. Stays false while the profile is loading, so
   * the button never flashes in and out.
   */
  const profileGaps = profile.data
    ? profile.data.subjects.length === 0 ||
      profile.data.areas.length === 0 ||
      !profile.data.institution ||
      profile.data.experience_years == null ||
      profile.data.gender == null
    : false

  /**
   * A tutor who has not said whether they are male or female is only shown
   * posts open to any tutor, because we cannot assert they qualify for the
   * rest. That is a quiet subtraction from the board, so it is said out loud
   * — a shorter list with no explanation reads as there being no work.
   */
  const genderUnset = profile.data != null && profile.data.gender == null

  const applied = appliedFilters(filters)
  const matches = rows.filter((r) => r.view.isMatch).length
  const plus = canLoadMore ? '+' : ''
  const firstName = user?.full_name?.split(' ')[0] ?? ''

  /**
   * What the board holds, in one line, before a single card is read — the
   * tutor's counterpart to the guardian's "6 bids are waiting for you".
   */
  const headline = board.loading
    ? 'Open tuitions'
    : matches > 0
      ? `${matches}${plus} ${matches === 1 && !plus ? 'tuition matches' : 'tuitions match'} what you teach`
      : rows.length > 0
        ? `${rows.length}${plus} ${rows.length === 1 && !plus ? 'tuition is' : 'tuitions are'} open right now`
        : activeCount > 0
          ? 'Nothing matches these filters'
          : 'No open tuitions right now'

  return (
    <div className="find">
      <input
        type="checkbox"
        id="filter-drawer"
        className="find__drawerToggle"
        checked={drawerOpen}
        onChange={(e) => setDrawerOpen(e.target.checked)}
      />

      <aside className="find__side">
        <div className="find__drawerBar">
          <span>Filters</span>
          <label className="find__drawerClose" htmlFor="filter-drawer" aria-label="Close filters">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="m6 6 12 12M18 6 6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </label>
        </div>

        <FilterPanel filters={filters} onChange={setFilters} activeCount={activeCount} />

        <label className="find__drawerApply" htmlFor="filter-drawer">
          Show {rows.length} results
        </label>
      </aside>

      <label className="find__scrim" htmlFor="filter-drawer" aria-hidden="true" />

      <main className="find__main">
        {/* A filled tuition drops off the board, so without this the board is
            the one screen that says nothing about a win. Renders nothing until
            there is one, and the tutor can put it away. */}
        <HiredBanner />

        <section className="find__hero">
          <div className="find__heroText">
            <p className="find__hello">
              {greeting()}
              {firstName ? `, ${firstName}` : ''}
            </p>
            <h1 className="find__headline">{headline}</h1>
          </div>
          {profileGaps ? (
            <Link className="btn btn--blue find__heroAction" to="/tutor/setup">
              Finish your profile
              <ArrowRight />
            </Link>
          ) : (
            matches > 0 && (
              <span className="find__heroBadge">
                <Star filled />
                Matches carry an amber edge
              </span>
            )
          )}
        </section>

        <div className="find__toolbar">
          <div className="find__search">
            <Search />
            <input
              type="search"
              placeholder="Subject, class or area"
              aria-label="Search tuitions"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            />
            {filters.q && (
              <button
                type="button"
                className="find__searchClear"
                aria-label="Clear search"
                onClick={() => setFilters((f) => ({ ...f, q: '' }))}
              >
                <X />
              </button>
            )}
          </div>

          <label className="find__filterBtn" htmlFor="filter-drawer">
            <Filter />
            Filters
            {activeCount > 0 && <span className="find__filterCount">{activeCount}</span>}
          </label>
        </div>

        {applied.length > 0 && (
          <ul className="find__applied" aria-label="Filters on">
            {applied.map((a) => (
              <li key={a.key}>
                <button
                  type="button"
                  className="find__appliedChip"
                  onClick={() => setFilters(a.remove)}
                  aria-label={`Remove filter: ${a.label}`}
                >
                  {a.label}
                  <X />
                </button>
              </li>
            ))}
            {applied.length > 1 && (
              <li>
                <button
                  type="button"
                  className="find__appliedClear"
                  onClick={() => setFilters((f) => ({ ...EMPTY, sort: f.sort }))}
                >
                  Clear all
                </button>
              </li>
            )}
          </ul>
        )}

        {genderUnset && (
          <p className="find__notice">
            Some guardians ask for a male or female tutor. Add your gender to your
            profile to see those posts too.{' '}
            <Link to="/tutor/setup">Open profile</Link>
          </p>
        )}

        <div className="find__status">
          <p className="find__count">
            {board.loading ? (
              <span className="skel find__countSkel" aria-label="Loading" />
            ) : (
              <>
                <strong>
                  {rows.length}
                  {canLoadMore ? '+' : ''}
                </strong>{' '}
                {rows.length === 1 && !canLoadMore ? 'tuition' : 'tuitions'} open
              </>
            )}
          </p>
          <span className="find__live">
            <span className="find__liveDot" aria-hidden="true" />
            Live
          </span>
        </div>

        {board.error ? (
          <EmptyState
            title="Could not load tuitions"
            body={board.error}
            actionLabel="Try again"
            onAction={reloadBoard}
          />
        ) : board.loading ? (
          <SkeletonCards count={4} className="find__list" />
        ) : rows.length > 0 ? (
          <>
            <div className="find__list stagger">
              {rows.map(({ raw, view }) => (
                <TuitionCard
                  key={view.id}
                  tuition={view}
                  raw={raw}
                  onSavedChange={applySaved}
                />
              ))}
            </div>
            {canLoadMore && (
              <button
                type="button"
                className="btn btn--ghost btn--block find__more"
                onClick={loadMore}
                disabled={loadingMore}
              >
                {loadingMore ? 'Loading…' : 'Show more tuitions'}
              </button>
            )}
          </>
        ) : activeCount > 0 ? (
          <EmptyState
            icon={<Filter />}
            title="No tuitions match these filters"
            body="Try widening the area or clearing a filter."
            actionLabel="Clear filters"
            onAction={() => setFilters(EMPTY)}
          />
        ) : (
          /* Nothing is filtered, so the board is genuinely empty — telling
             someone to widen filters they never set reads as a fault in the
             app rather than an empty marketplace. */
          <EmptyState
            icon={<Search />}
            title="No tuitions posted yet"
            body={
              profileGaps
                ? 'New posts appear here the moment a guardian publishes one. Finish your teaching profile so you are ready to bid.'
                : 'New posts appear here the moment a guardian publishes one.'
            }
            /* Only offered when there is something to complete. A tutor whose
               profile is already done was being sent back to a finished form,
               which reads as the app not knowing what they had done. */
            actionLabel={profileGaps ? 'Complete your profile' : undefined}
            actionTo={profileGaps ? '/tutor/setup' : undefined}
          />
        )}
      </main>
    </div>
  )
}
