import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useNotifications } from '@/shared/chrome/NotificationsProvider'
import { useAuth } from '@/shared/auth/AuthProvider'
import { timeAgo } from '@/shared/api/adapt'
import { notificationTarget, notificationTone } from '@/shared/api/notifications'
import type { ApiNotification } from '@/shared/api/types'
import {
  Bell,
  ChevronDown,
  Download,
  GraduationCap,
  Moon,
  Star,
  LogOut,
  MessageCircle,
  Sliders,
  Sun,
  User,
} from '@/shared/components/Icon/Icon'
import { useTheme } from '@/shared/theme/theme'
import { useInstallPrompt } from '@/shared/pwa/pwa'
import type { Role } from '@/shared/types'
import './TopBar.css'

interface Props {
  role: Role
  /** Only used to name the section nav for screen readers. */
  roleLabel: string
  /** The section tabs for this role. */
  links: { to: string; label: string }[]
  profilePath: string
}

/**
 * One bar for both roles. The bell and account menus are native <details>
 * disclosures, so they open and close without any JavaScript.
 *
 * On a phone the tabs here give way to the bottom bar, which puts the same
 * destinations under a thumb; what stays is the brand, the bell and the
 * account menu.
 */
export default function TopBar({ role, roleLabel, links, profilePath }: Props) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { notifications, loading, unread, unreadMessages, markRead, markAllRead } =
    useNotifications()
  const { theme, toggle: toggleTheme } = useTheme()
  const { canInstall, install } = useInstallPrompt()

  const fullName = user?.full_name ?? ''
  const name = fullName.split(' ')[0] || 'Account'
  const initials =
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('') || '?'
  const meta = user?.phone ? `+880 ${user.phone.replace(/^0/, '')}` : ''

  /**
   * Follow a notification: clear its dot straight away, then navigate.
   *
   * Opening the menu already marks everything read, so this now matters only
   * for a row that arrived while the menu was sitting open. It is a no-op on
   * an already-read row, so it costs nothing to keep.
   */
  function openNote(note: ApiNotification) {
    markRead(note.id)
  }

  // Re-keying on the path remounts the menus, so they close after navigating.
  const { pathname } = useLocation()

  return (
    <header className="tbar">
      <div className="tbar__inner">
        {/* This bar only renders inside a signed-in layout, so the mark goes
            to the reader's own home rather than the marketing page they
            stopped being the audience for when they signed in. `/tutor` and
            `/guardian` redirect to each role's index, so what "home" means
            stays defined in one place — the router. */}
        <Link className="tbar__brand" to={`/${role}`} aria-label={`${roleLabel} home`}>
          <span className="tbar__mark" aria-hidden="true" />
          <span className="tbar__name">TuitionBD</span>
        </Link>

        <nav className="tbar__nav" aria-label={`${roleLabel} sections`}>
          {links.map((link) => (
            <NavLink key={link.to} className="tbar__tab" to={link.to}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="tbar__right">
          <Link
            className="tbar__icon tbar__iconLink"
            to={`/${role}/messages`}
            aria-label={
              unreadMessages > 0 ? `Messages, ${unreadMessages} unread` : 'Messages'
            }
          >
            <MessageCircle className="tbar__bell" />
            {unreadMessages > 0 && (
              <span className="tbar__badge" aria-hidden="true">
                {unreadMessages}
              </span>
            )}
          </Link>

          <details
            className="tbar__pop"
            key={`bell-${pathname}`}
            /**
             * Opening the bell is reading it.
             *
             * Clearing each row only when it was followed left the badge
             * sitting on news already seen — a count that had stopped meaning
             * "something new" and so had stopped being worth looking at. Fires
             * on open only; `markAllRead` updates locally first and refetches
             * if the write fails, so the badge goes at once either way.
             */
            onToggle={(event) => {
              if (event.currentTarget.open && unread > 0) void markAllRead()
            }}
          >
            <summary className="tbar__icon" aria-label={`Notifications, ${unread} unread`}>
              <Bell className="tbar__bell" />
              {unread > 0 && (
                <span className="tbar__badge" aria-hidden="true">
                  {unread}
                </span>
              )}
            </summary>

            <div className="tbar__menu tbar__menu--wide">
              <p className="tbar__menuHead">Notifications</p>
              {loading && notifications.length === 0 && (
                <p className="tbar__noteEmpty">Loading…</p>
              )}
              {!loading && notifications.length === 0 && (
                <p className="tbar__noteEmpty">Nothing new right now.</p>
              )}
              {/* Every row leads somewhere — see notificationTarget — so there
                  is no longer a plain, unclickable variant. */}
              {notifications.slice(0, 12).map((note) => (
                <Link
                  key={note.id}
                  to={notificationTarget(note, role)}
                  className={`tbar__note tbar__note--link tbar__note--${notificationTone(
                    note,
                  )}${note.read_at ? ' is-read' : ''}`}
                  onClick={() => openNote(note)}
                >
                  <span className="tbar__noteDot" aria-hidden="true" />
                  <span>
                    <span className="tbar__noteTitle">{note.title}</span>
                    <span className="tbar__noteMeta">
                      {note.meta ? `${note.meta} · ` : ''}
                      {timeAgo(note.created_at)}
                    </span>
                  </span>
                </Link>
              ))}

              <div className="tbar__menuFoots">
                <Link
                  className="tbar__menuFoot"
                  to={role === 'tutor' ? '/tutor/bids' : '/guardian/tuitions'}
                >
                  {role === 'tutor' ? 'See all my bids' : 'See all tuitions'}
                </Link>
              </div>
            </div>
          </details>

          <details className="tbar__pop" key={`account-${pathname}`}>
            <summary className="tbar__account" aria-label="Account menu">
              <span className="tbar__avatar" aria-hidden="true">
                {initials}
              </span>
              <span className="tbar__accountName">{name}</span>
              <ChevronDown className="tbar__chev" />
            </summary>

            <div className="tbar__menu">
              <div className="tbar__menuUser">
                <span className="tbar__avatar tbar__avatar--lg" aria-hidden="true">
                  {initials}
                </span>
                <span className="tbar__menuUserText">
                  <span className="tbar__menuName">{fullName}</span>
                  <span className="tbar__menuMeta">{meta}</span>
                </span>
              </div>

              <Link className="tbar__menuItem" to={profilePath}>
                <User className="tbar__menuIcon" />
                My profile
              </Link>
              {role === 'tutor' ? (
                <>
                  <Link className="tbar__menuItem" to="/tutor/setup">
                    <GraduationCap className="tbar__menuIcon" />
                    Teaching profile
                  </Link>
                  <Link className="tbar__menuItem" to="/tutor/reviews">
                    <Star className="tbar__menuIcon" />
                    My reviews
                  </Link>
                </>
              ) : (
                <Link className="tbar__menuItem" to="/guardian/settings">
                  <Sliders className="tbar__menuIcon" />
                  Settings
                </Link>
              )}

              <span className="tbar__menuRule" aria-hidden="true" />

              <button type="button" className="tbar__menuItem" onClick={toggleTheme}>
                {theme === 'dark' ? (
                  <Sun className="tbar__menuIcon" />
                ) : (
                  <Moon className="tbar__menuIcon" />
                )}
                {theme === 'dark' ? 'Light mode' : 'Dark mode'}
              </button>
              {canInstall && (
                <button type="button" className="tbar__menuItem" onClick={() => void install()}>
                  <Download className="tbar__menuIcon" />
                  Install app
                </button>
              )}

              <span className="tbar__menuRule" aria-hidden="true" />

              <button
                type="button"
                className="tbar__menuItem tbar__menuItem--danger"
                onClick={() => {
                  logout()
                  navigate('/login', { replace: true })
                }}
              >
                <LogOut className="tbar__menuIcon" />
                Log out
              </button>
            </div>
          </details>
        </div>
      </div>
    </header>
  )
}
