import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Inbox } from '@/shared/components/Icon/Icon'
import './EmptyState.css'

interface Props {
  title: string
  body: string
  actionLabel?: string
  actionTo?: string
  /**
   * An action that is not a destination — clearing filters, retrying. A link
   * back to the page the reader is already on did nothing for either: the
   * filters live in state, and the URL never changed.
   */
  onAction?: () => void
  /** A glyph for what is missing. Defaults to an empty tray. */
  icon?: ReactNode
}

/** Shown wherever a list can legitimately come back with nothing in it. */
export default function EmptyState({ title, body, actionLabel, actionTo, onAction, icon }: Props) {
  return (
    <div className="empty fade-in">
      <span className="empty__icon" aria-hidden="true">
        {icon ?? <Inbox />}
      </span>
      <h2 className="empty__title">{title}</h2>
      <p className="empty__body">{body}</p>
      {actionLabel && onAction ? (
        <button type="button" className="btn btn--primary empty__action" onClick={onAction}>
          {actionLabel}
        </button>
      ) : (
        actionLabel &&
        actionTo && (
          <Link className="btn btn--primary empty__action" to={actionTo}>
            {actionLabel}
          </Link>
        )
      )}
    </div>
  )
}
