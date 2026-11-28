import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from '@/shared/components/Icon/Icon'
import './PageHeader.css'

interface Props {
  title: string
  /**
   * One line, only when it tells the reader something they could not work out
   * from the title. Most screens do not need it.
   */
  subtitle?: string
  /** A back link, for screens reached from somewhere specific. */
  back?: { to: string; label: string }
  /** The screen's single primary action. */
  action?: ReactNode
}

/**
 * The top of every screen, so they all start the same way.
 *
 * Each page used to roll its own: different title sizes, different gaps, a
 * paragraph of explanation on some and nothing on others. The subtitle is
 * optional and deliberately capped at one line — a screen that needs a
 * paragraph to explain itself has a layout problem, not a copy problem.
 */
export default function PageHeader({ title, subtitle, back, action }: Props) {
  return (
    <header className="phead">
      {back && (
        <Link className="phead__back" to={back.to}>
          <ArrowLeft />
          {back.label}
        </Link>
      )}
      <div className="phead__row">
        <div className="phead__text">
          <h1 className="phead__title">{title}</h1>
          {subtitle && <p className="phead__sub">{subtitle}</p>}
        </div>
        {action && <div className="phead__action">{action}</div>}
      </div>
    </header>
  )
}
