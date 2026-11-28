import { NavLink } from 'react-router-dom'
import {
  Inbox,
  MessageCircle,
  Plus,
  Search,
  Tag,
  User,
} from '@/shared/components/Icon/Icon'
import { useNotifications } from '@/shared/chrome/NotificationsProvider'
import type { Role } from '@/shared/types'
import './BottomNav.css'

interface Item {
  to: string
  label: string
  Icon: (props: { className?: string }) => React.ReactElement
  /** Which counter, if any, badges this tab. */
  badge?: 'updates' | 'messages'
  /** Match child routes too — a thread is still Messages. */
  deep?: boolean
}

const ITEMS: Record<Role, Item[]> = {
  tutor: [
    { to: '/tutor/tuitions', label: 'Find', Icon: Search },
    // Carries the unread badge, because a decision on a bid is what the
    // tutor is waiting for and this is where it lands.
    { to: '/tutor/bids', label: 'My Bids', Icon: Tag, badge: 'updates' },
    {
      to: '/tutor/messages',
      label: 'Chats',
      Icon: MessageCircle,
      badge: 'messages',
      deep: true,
    },
    { to: '/tutor/profile', label: 'Profile', Icon: User },
  ],
  guardian: [
    // Carries the unread badge now that it holds the decisions too — the
    // guardian's equivalent of the tutor's My Bids.
    { to: '/guardian/tuitions', label: 'Tuitions', Icon: Inbox, badge: 'updates' },
    { to: '/guardian/post', label: 'Post', Icon: Plus },
    {
      to: '/guardian/messages',
      label: 'Chats',
      Icon: MessageCircle,
      badge: 'messages',
      deep: true,
    },
    { to: '/guardian/profile', label: 'Profile', Icon: User },
  ],
}

/**
 * The phone's navigation.
 *
 * The top bar squeezes its tabs into a scrolling strip on a narrow screen,
 * which is reachable but easy to miss and nowhere near a thumb. This is the
 * same set of destinations put where a thumb already is, and it is the only
 * nav on a phone — the top bar hides its tabs at the same breakpoint.
 */
export default function BottomNav({ role }: { role: Role }) {
  const { unread, unreadMessages } = useNotifications()

  function countFor(item: Item): number {
    if (item.badge === 'updates') return unread
    if (item.badge === 'messages') return unreadMessages
    return 0
  }

  return (
    <nav className="bnav" aria-label="Sections">
      {ITEMS[role].map((item) => {
        const count = countFor(item)
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={!item.deep}
            className={({ isActive }) => `bnav__item${isActive ? ' is-active' : ''}`}
          >
            <span className="bnav__iconWrap">
              <item.Icon className="bnav__icon" />
              {count > 0 && (
                <span className="bnav__badge" aria-hidden="true">
                  {count > 9 ? '9+' : count}
                </span>
              )}
            </span>
            <span className="bnav__label">{item.label}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}
