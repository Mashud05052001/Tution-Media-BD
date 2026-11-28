import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import EmptyState from '@/shared/components/EmptyState/EmptyState'
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  FileText,
  MessageCircle,
  Phone,
  Search,
  Send,
  X,
} from '@/shared/components/Icon/Icon'
import { api, ApiError } from '@/shared/api/client'
import { useAsync, usePoll } from '@/shared/api/hooks'
import { avatarTone, initialsOf, timeAgo } from '@/shared/api/adapt'
import { useNotifications } from '@/shared/chrome/NotificationsProvider'
import { useAuth } from '@/shared/auth/AuthProvider'
import type { ApiMessage, ApiThread } from '@/shared/api/types'
import './Messages.css'

/** +880 1712 345678, from the 01712345678 the API stores. */
function dialable(phone: string): string {
  return `+880${phone.replace(/^0/, '')}`
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

function dayLabel(iso: string): string {
  const then = new Date(iso)
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(new Date()) - midnight(then)) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return then.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

/** Two messages this close together, from the same person, read as one turn. */
const GROUP_GAP_MS = 5 * 60_000

/** Scrolled within this many pixels of the end counts as "at the latest". */
const NEAR_END_PX = 96

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function Avatar({ name, hired, size }: { name: string; hired?: boolean; size?: 'sm' }) {
  return (
    <span
      className={`chatav tone-${avatarTone(name)}${size ? ` chatav--${size}` : ''}`}
      aria-hidden="true"
    >
      {initialsOf(name)}
      {hired && (
        <span className="chatav__hired">
          <Check />
        </span>
      )}
    </span>
  )
}

type Filter = 'all' | 'unread' | 'hired'

export default function Messages() {
  const { user } = useAuth()
  const { threadId } = useParams()
  const navigate = useNavigate()
  // Opening a thread marks it read server-side, so the badges in both bars
  // are stale the moment the pane paints. This is what corrects them.
  const bell = useNotifications()
  const role = user?.role === 'tutor' ? 'tutor' : 'guardian'
  const home = `/${role}`
  const openId = threadId ? Number(threadId) : null

  const loadThreads = useCallback(
    (signal: AbortSignal) => api<ApiThread[]>('/chat/threads', { signal }),
    [],
  )
  const threads = useAsync(loadThreads, { key: 'chat:threads' })
  usePoll(threads.reload, 30_000)

  const threadList = useMemo(() => threads.data ?? [], [threads.data])
  const open = useMemo(
    () => threadList.find((t) => t.id === openId) ?? null,
    [threadList, openId],
  )

  /**
   * Narrowing the list.
   *
   * A tutor teaching four students, or a guardian who shortlisted six tutors,
   * has a list long enough that "the one about Class 7" is a search, not a
   * scroll. Both filters run on what is already loaded.
   */
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const unreadThreads = threadList.filter((t) => t.unread > 0).length
  const hiredThreads = threadList.filter((t) => t.hired).length
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return threadList.filter((t) => {
      if (filter === 'unread' && t.unread === 0) return false
      if (filter === 'hired' && !t.hired) return false
      if (!q) return true
      return [t.other.name, t.post_title, t.post_code, t.last_message ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [threadList, query, filter])

  // Where to send someone with no threads yet: the screen that opens them.
  const startFrom =
    role === 'tutor'
      ? { to: '/tutor/bids', label: 'See your bids' }
      : { to: '/guardian/tuitions', label: 'Review your bids' }

  return (
    <main className={`msgs${openId != null ? ' is-open' : ''}`}>
      <aside className="msgs__list">
        <header className="msgs__listHead">
          <div className="msgs__titleRow">
            <h1 className="msgs__title">Messages</h1>
            {unreadThreads > 0 && (
              <span className="msgs__unreadPill" key={unreadThreads}>
                {unreadThreads} unread
              </span>
            )}
          </div>

          {threadList.length > 0 && (
            <>
              <label className="msgs__search">
                <Search />
                <input
                  type="search"
                  placeholder="Search people or tuitions"
                  aria-label="Search conversations"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="msgs__searchClear"
                    aria-label="Clear search"
                    onClick={() => setQuery('')}
                  >
                    <X />
                  </button>
                )}
              </label>

              <div className="msgs__filters" role="tablist" aria-label="Show">
                {(
                  [
                    ['all', 'All', threadList.length],
                    ['unread', 'Unread', unreadThreads],
                    ['hired', 'Hired', hiredThreads],
                  ] as const
                ).map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={filter === id}
                    className={`msgs__filter${filter === id ? ' is-on' : ''}`}
                    onClick={() => setFilter(id)}
                  >
                    {label}
                    <span className="msgs__filterCount">{count}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </header>

        {threads.loading && threadList.length === 0 ? (
          <ul className="msgs__threads" aria-busy="true" aria-label="Loading">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="msgs__skelRow" aria-hidden="true">
                <span className="skel msgs__skelAvatar" />
                <span className="msgs__skelLines">
                  <span className="skel msgs__skelLine" />
                  <span className="skel msgs__skelLine msgs__skelLine--short" />
                </span>
              </li>
            ))}
          </ul>
        ) : threadList.length === 0 ? (
          <div className="msgs__listEmpty fade-in">
            <span className="msgs__emptyDisc" aria-hidden="true">
              <MessageCircle />
            </span>
            <p className="msgs__emptyTitle">No conversations yet</p>
            <p className="msgs__quiet">
              {role === 'tutor'
                ? 'A thread opens the moment a guardian shortlists or accepts your bid.'
                : 'Shortlist a tutor from any bid on your posts and a thread opens with them.'}
            </p>
            <Link className="btn btn--primary btn--sm" to={startFrom.to}>
              {startFrom.label}
            </Link>
          </div>
        ) : shown.length === 0 ? (
          <div className="msgs__listEmpty fade-in">
            <p className="msgs__emptyTitle">
              {query ? `Nothing matches “${query.trim()}”` : `No ${filter} conversations`}
            </p>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setQuery('')
                setFilter('all')
              }}
            >
              Show all
            </button>
          </div>
        ) : (
          // Keyed by the view, so changing the filter replays the entrance
          // rather than reshuffling rows in place.
          <ul className="msgs__threads stagger" key={`${filter}:${query.trim()}`}>
            {shown.map((thread) => (
              <li key={thread.id}>
                <Link
                  className={`msgs__thread${thread.id === openId ? ' is-active' : ''}${
                    thread.unread > 0 ? ' is-unread' : ''
                  }`}
                  to={`${home}/messages/${thread.id}`}
                  aria-current={thread.id === openId ? 'page' : undefined}
                >
                  <Avatar name={thread.other.name} hired={thread.hired} />
                  <span className="msgs__threadText">
                    <span className="msgs__threadTop">
                      <span className="msgs__threadName">{thread.other.name}</span>
                      {thread.last_message_at && (
                        <span className="msgs__threadTime">{timeAgo(thread.last_message_at)}</span>
                      )}
                    </span>
                    <span className="msgs__threadPost">
                      {thread.post_title} · {thread.post_code}
                    </span>
                    <span className="msgs__threadBottom">
                      <span className="msgs__threadLast">
                        {thread.last_message ?? 'No messages yet — say hello.'}
                      </span>
                      {thread.unread > 0 && (
                        // Keyed on the number, so a new arrival pops the count.
                        <span className="msgs__count" key={thread.unread}>
                          {thread.unread > 99 ? '99+' : thread.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="msgs__pane">
        {openId == null ? (
          <div className="msgs__placeholder fade-in">
            <span className="msgs__placeholderArt" aria-hidden="true">
              <span className="msgs__placeholderBubble msgs__placeholderBubble--a" />
              <span className="msgs__placeholderBubble msgs__placeholderBubble--b" />
              <span className="msgs__placeholderBubble msgs__placeholderBubble--c" />
            </span>
            <p className="msgs__placeholderTitle">
              {unreadThreads > 0
                ? `${unreadThreads} ${unreadThreads === 1 ? 'conversation has' : 'conversations have'} something new`
                : 'Pick a conversation'}
            </p>
            <p className="msgs__quiet">
              Each thread stays attached to the tuition it is about, so nothing gets crossed.
            </p>
          </div>
        ) : (
          <Conversation
            key={openId}
            threadId={openId}
            thread={open}
            meId={user?.id ?? -1}
            role={role}
            home={home}
            onRead={bell.reload}
            onSent={() => {
              threads.reload()
              bell.reload()
            }}
            onMissing={() => navigate(`${home}/messages`, { replace: true })}
          />
        )}
      </section>
    </main>
  )
}

/* ---------- one open thread ---------- */

/**
 * A message as the thread holds it.
 *
 * `key` stays the same when a pending message is swapped for the server's
 * copy, so the bubble is updated in place rather than unmounted and animated
 * in a second time. `sending` marks the optimistic copy.
 */
type Row = ApiMessage & { key: number; sending?: boolean }

/** Opening lines for an empty thread, by who is writing. */
const STARTERS: Record<'tutor' | 'guardian', string[]> = {
  tutor: [
    'Assalamu alaikum! When would you like me to start?',
    'Which topics should we focus on first?',
    'Could you share the exact address and a landmark?',
  ],
  guardian: [
    'When can you start?',
    'Could you take a trial class first?',
    'What time suits you on the teaching days?',
  ],
}

function Conversation({
  threadId,
  thread,
  meId,
  role,
  home,
  onRead,
  onSent,
  onMissing,
}: {
  threadId: number
  /** From the list, when it has loaded; the header falls back until then. */
  thread: ApiThread | null
  meId: number
  role: 'tutor' | 'guardian'
  home: string
  /** Reading the thread clears its unread rows; the badges need telling. */
  onRead: () => void
  onSent: () => void
  onMissing: () => void
}) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Bumped on every send, so the send icon's fly-off replays each time.
  const [sentTick, setSentTick] = useState(0)
  // Messages created after this moment are new arrivals and animate in;
  // the ones already there when the thread opened arrive as one block.
  const [openedAt] = useState(() => Date.now())
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const loadMessages = useCallback(
    (signal: AbortSignal) =>
      api<ApiMessage[]>(`/chat/threads/${threadId}/messages`, { signal }),
    [threadId],
  )
  // Not cached by key: a thread read from cache would paint messages that may
  // already have been answered, and this is the one screen where that matters.
  const messages = useAsync(loadMessages)
  usePoll(messages.reload, 12_000)

  /**
   * The server's rows, plus anything still on its way there.
   *
   * Pending messages live apart from the fetched list, so a poll landing
   * mid-send cannot wipe one out. Once sent, the server's copy joins the list
   * under the pending bubble's key (`delivered`), so it settles in place.
   */
  const [pending, setPending] = useState<Row[]>([])
  const [delivered, setDelivered] = useState<Map<number, number>>(() => new Map())
  const rows = useMemo<Row[]>(() => {
    const fetched = (messages.data ?? []).map((m) => ({ ...m, key: delivered.get(m.id) ?? m.id }))
    return [...fetched, ...pending]
  }, [messages.data, pending, delivered])

  const { error: loadError } = messages

  // Fires once per thread opened, not per poll: the unread rows are gone
  // after the first read, so there is nothing left for a later fetch to
  // clear.
  const told = useRef(false)
  useEffect(() => {
    if (!told.current && rows.length > 0) {
      told.current = true
      onRead()
    }
  }, [rows.length, onRead])

  // A thread that 404s was deleted with its post, or never belonged to this
  // account. Either way the pane cannot show it, so step back to the list.
  useEffect(() => {
    if (loadError && loadError.toLowerCase().includes('no such conversation')) onMissing()
  }, [loadError, onMissing])

  /**
   * Following the conversation.
   *
   * It used to jump to the bottom on every change, including a poll landing
   * while the reader had scrolled up to find something — which threw them
   * back to the end mid-sentence. Now it follows only a reader already at
   * the end (or one who just sent something); anyone else gets a "new
   * messages" button and keeps their place.
   */
  const [pinned, setPinned] = useState(true)
  const [seen, setSeen] = useState(0)
  const opened = useRef(false)

  function onScroll() {
    const el = scrollRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END_PX
    setPinned(near)
    if (near) setSeen(rows.length)
  }

  function toEnd(smooth: boolean) {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' })
  }

  const lastRow = rows[rows.length - 1]
  useEffect(() => {
    if (rows.length === 0) return
    if (!opened.current) {
      opened.current = true
      toEnd(false)
      return
    }
    if (pinned || lastRow?.sender_id === meId) toEnd(true)
    // `pinned` is read, not watched: scrolling must not re-trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length, lastRow?.key])

  const unseen = pinned ? 0 : rows.slice(seen).filter((m) => m.sender_id !== meId).length

  // The box grows with what is typed, up to a few lines. `field-sizing` does
  // this on its own in Chromium; Safari needs the measurement.
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    // scrollHeight leaves out the border, which showed a scrollbar on a box
    // that was not yet full; it scrolls only once it reaches its cap.
    const full = el.scrollHeight + el.offsetHeight - el.clientHeight
    el.style.height = `${Math.min(full, 132)}px`
    el.style.overflowY = full > 132 ? 'auto' : 'hidden'
  }, [draft])

  async function send(event?: React.FormEvent) {
    event?.preventDefault()
    const body = draft.trim()
    if (!body || sending) return

    setSending(true)
    setError(null)
    setSentTick((n) => n + 1)
    // Shown straight away with a negative id, so the thread does not sit still
    // while the round trip happens.
    const temp: Row = {
      id: -Date.now(),
      key: -Date.now(),
      conversation_id: threadId,
      sender_id: meId,
      body,
      read_at: null,
      created_at: new Date().toISOString(),
      sending: true,
    }
    setPending((p) => [...p, temp])
    setDraft('')

    try {
      const saved = await api<ApiMessage>(`/chat/threads/${threadId}/messages`, {
        method: 'POST',
        body: { body },
      })
      // The bubble keeps its key, so it settles in place — the clock turns
      // into a tick — instead of disappearing and animating in again.
      setDelivered((d) => new Map(d).set(saved.id, temp.key))
      messages.mutate((current) =>
        current?.some((m) => m.id === saved.id) ? current : [...(current ?? []), saved],
      )
      setPending((p) => p.filter((m) => m.key !== temp.key))
      onSent()
    } catch (err) {
      setPending((p) => p.filter((m) => m.key !== temp.key))
      // Handed back rather than lost, so a failed send is a retry and not a
      // retype.
      setDraft(body)
      setError(err instanceof ApiError ? err.message : 'Could not send that message')
    } finally {
      setSending(false)
    }
  }

  /**
   * Days, and the turns inside them.
   *
   * Grouped so each day's label can stick to the top of the pane while its
   * messages scroll under it. Within a day, consecutive messages from one
   * person a few minutes apart form one turn: one stack of bubbles with
   * joined corners, one avatar and one time, instead of a time on every line.
   */
  const days = useMemo(() => {
    const out: { label: string; rows: { row: Row; first: boolean; last: boolean }[] }[] = []
    rows.forEach((row, i) => {
      const label = dayLabel(row.created_at)
      if (out.length === 0 || out[out.length - 1]!.label !== label) out.push({ label, rows: [] })
      const prev = rows[i - 1]
      const next = rows[i + 1]
      const t = new Date(row.created_at).getTime()
      const joinsPrev =
        prev &&
        prev.sender_id === row.sender_id &&
        dayLabel(prev.created_at) === label &&
        t - new Date(prev.created_at).getTime() < GROUP_GAP_MS
      const joinsNext =
        next &&
        next.sender_id === row.sender_id &&
        dayLabel(next.created_at) === label &&
        new Date(next.created_at).getTime() - t < GROUP_GAP_MS
      out[out.length - 1]!.rows.push({ row, first: !joinsPrev, last: !joinsNext })
    })
    return out
  }, [rows])

  const otherName = thread?.other.name ?? ''
  const firstName = otherName.split(' ')[0]
  const postHref = thread
    ? thread.other.role === 'tutor'
      ? `/guardian/bids/${thread.post_id}`
      : `/tutor/bid/${thread.post_id}`
    : null
  const ready = draft.trim().length > 0

  return (
    <div className="conv">
      <header className="conv__head">
        <Link className="conv__back" to={`${home}/messages`} aria-label="Back to all messages">
          <ArrowLeft className="conv__backIcon" />
        </Link>

        {thread ? (
          <Avatar name={thread.other.name} hired={thread.hired} />
        ) : (
          <span className="skel chatav" aria-hidden="true" />
        )}

        <div className="conv__who">
          <p className="conv__name">
            <span className="conv__nameText">{thread?.other.name ?? 'Conversation'}</span>
            {thread?.hired && <span className="conv__hired">Hired</span>}
          </p>
          <p className="conv__meta">
            {thread ? `${thread.post_title} · ${thread.post_code}` : ''}
          </p>
        </div>

        <div className="conv__tools">
          {thread?.other.phone && (
            <a
              className="conv__tool"
              href={`tel:${dialable(thread.other.phone)}`}
              title={`Call ${dialable(thread.other.phone)}`}
              aria-label={`Call ${thread.other.name}`}
            >
              <Phone className="conv__toolIcon" />
              <span className="conv__toolLabel">Call</span>
            </a>
          )}
          {postHref && (
            <Link className="conv__tool" to={postHref} aria-label="View the tuition post">
              <FileText className="conv__toolIcon" />
              <span className="conv__toolLabel">View post</span>
            </Link>
          )}
        </div>
      </header>

      <div className="conv__body">
        <div className="conv__scroll" ref={scrollRef} onScroll={onScroll}>
          {messages.loading && rows.length === 0 ? (
            <div className="conv__skel" aria-busy="true" aria-label="Loading messages">
              <span className="skel conv__skelBubble" />
              <span className="skel conv__skelBubble conv__skelBubble--wide" />
              <span className="skel conv__skelBubble conv__skelBubble--mine" />
              <span className="skel conv__skelBubble" />
            </div>
          ) : loadError && rows.length === 0 ? (
            <EmptyState
              title="Could not load this conversation"
              body={loadError}
              actionLabel="Try again"
              onAction={messages.reload}
            />
          ) : rows.length === 0 ? (
            <div className="conv__start fade-in">
              {thread && <Avatar name={thread.other.name} hired={thread.hired} />}
              <p className="conv__startTitle">
                {firstName ? `Say hello to ${firstName}` : 'Start the conversation'}
              </p>
              <p className="conv__startBody">
                Your number stays private until a bid is accepted — ask anything here first.
              </p>
              <div className="conv__starters">
                {STARTERS[role].map((line) => (
                  <button
                    key={line}
                    type="button"
                    className="conv__starter"
                    onClick={() => {
                      setDraft(line)
                      inputRef.current?.focus()
                    }}
                  >
                    {line}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="conv__thread fade-in">
              {days.map((day) => (
                <section key={day.label} className="conv__day">
                  <p className="conv__dayLabel">
                    <span>{day.label}</span>
                  </p>
                  {day.rows.map(({ row, first, last }) => {
                    const mine = row.sender_id === meId
                    const fresh = new Date(row.created_at).getTime() > openedAt
                    return (
                      <div
                        key={row.key}
                        className={`conv__row${mine ? ' is-mine' : ''}${first ? ' is-first' : ''}${
                          last ? ' is-last' : ''
                        }${fresh ? ' is-fresh' : ''}`}
                      >
                        {!mine && (
                          <span className="conv__rowAvatar">
                            {last && otherName && <Avatar name={otherName} size="sm" />}
                          </span>
                        )}
                        <div
                          className={`conv__bubble${row.sending ? ' is-sending' : ''}`}
                          title={clockTime(row.created_at)}
                        >
                          <p className="conv__text">{row.body}</p>
                          {last && (
                            <p className="conv__stamp">
                              {clockTime(row.created_at)}
                              {mine &&
                                (row.sending ? (
                                  <>
                                    <Clock className="conv__tick" />
                                    <span className="sr-only">Sending</span>
                                  </>
                                ) : row.read_at ? (
                                  <>
                                    <CheckCheck className="conv__tick is-read" />
                                    <span className="sr-only">Read</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="conv__tick" />
                                    <span className="sr-only">Sent</span>
                                  </>
                                ))}
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </section>
              ))}
            </div>
          )}
        </div>

        {!pinned && rows.length > 0 && (
          <button
            type="button"
            className={`conv__jump${unseen > 0 ? ' has-new' : ''}`}
            onClick={() => toEnd(true)}
            aria-label={unseen > 0 ? `${unseen} new messages, jump to latest` : 'Jump to latest'}
          >
            <ArrowDown />
            {unseen > 0 && <span key={unseen}>{unseen} new</span>}
          </button>
        )}
      </div>

      {error && (
        <p className="conv__error" role="alert">
          {error} — your message is back in the box, press send to try again.
        </p>
      )}

      <form className="conv__composer" onSubmit={send}>
        <div className="conv__field">
          <textarea
            ref={inputRef}
            className="conv__input"
            placeholder={firstName ? `Message ${firstName}…` : 'Write a message…'}
            rows={1}
            value={draft}
            maxLength={2000}
            enterKeyHint="send"
            autoCapitalize="sentences"
            aria-label="Message"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends; Shift+Enter starts a line. On a touch keyboard
              // Enter is a newline, so the button is the only way there.
              if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
                e.preventDefault()
                void send()
              }
            }}
          />
          {draft.length > 1800 && (
            <span className="conv__counter">{2000 - draft.length}</span>
          )}
        </div>
        <button
          type="submit"
          className={`conv__send${ready ? ' is-ready' : ''}`}
          disabled={sending || !ready}
          // Keeps focus in the text box, so on a phone the keyboard stays up
          // between messages instead of dropping and coming back on each send.
          onPointerDown={(e) => e.preventDefault()}
          aria-label="Send message"
        >
          <span className={`conv__sendIcon${sentTick > 0 ? ' is-flying' : ''}`} key={sentTick}>
            <Send />
          </span>
        </button>
      </form>
    </div>
  )
}
