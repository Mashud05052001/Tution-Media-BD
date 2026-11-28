import type { KeyboardEvent, ReactNode } from 'react'
import './StatusHero.css'

export type HeroTone = 'amber' | 'blue' | 'green' | 'rose' | 'slate'

export interface HeroTile<T extends string> {
  id: T
  label: string
  /** What the number counts, under it. Dropped on a phone. */
  hint: string
  icon: ReactNode
  count: number
  tone: HeroTone
  /** A dot that breathes on the tile while it holds something — "this wants you". */
  pulse?: boolean
}

interface Props<T extends string> {
  /** The small line above the headline, usually the greeting. */
  hello: string
  /** One sentence that says where things stand. */
  headline: string
  /** The screen's one primary action, beside the headline. */
  action?: ReactNode
  /** Anything that belongs under the headline: a nudge, a link. */
  children?: ReactNode
  tiles: HeroTile<T>[]
  active: T
  onSelect: (id: T) => void
  /** Counts read "–" until the data behind them has arrived. */
  loading?: boolean
  label: string
}

/**
 * The band at the top of each role's home: where things stand, and the tiles
 * that open each state.
 *
 * Both halves of the app used to start differently — the guardian on a navy
 * band with counts you could press, the tutor on a plain title over an
 * underlined tab row — so moving between them felt like two products. This is
 * the one shape both use. The number on each tile is the reason to open it, so
 * the tile is the tab. The band's glow takes the role's colour from
 * `data-role` on <html>; the tiles take the colour of the state they hold.
 */
export default function StatusHero<T extends string>({
  hello,
  headline,
  action,
  children,
  tiles,
  active,
  onSelect,
  loading,
  label,
}: Props<T>) {
  // Arrow keys move between tiles, as in any tab row.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const index = tiles.findIndex((t) => t.id === active)
    const next = tiles[(index + step + tiles.length) % tiles.length]
    onSelect(next.id)
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    buttons[tiles.indexOf(next)]?.focus()
  }

  return (
    <section className="shero">
      <div className="shero__top">
        <div className="shero__text">
          <p className="shero__hello">{hello}</p>
          <h1 className="shero__headline">{headline}</h1>
          {children}
        </div>
        {action && <div className="shero__action">{action}</div>}
      </div>

      <div
        className={`shero__tiles shero__tiles--${tiles.length}`}
        role="tablist"
        aria-label={label}
        style={{ ['--tiles' as string]: tiles.length }}
        onKeyDown={onKeyDown}
      >
        {tiles.map((tile) => {
          const isActive = tile.id === active
          return (
            <button
              key={tile.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              className={`shero__tile shero__tile--${tile.tone}${isActive ? ' is-active' : ''}${
                tile.pulse && tile.count > 0 ? ' is-pulsing' : ''
              }`}
              onClick={() => onSelect(tile.id)}
            >
              <span className="shero__tileTop">
                <span className="shero__tileIcon" aria-hidden="true">
                  {tile.icon}
                </span>
                <span className="shero__tileLabel">{tile.label}</span>
              </span>
              {/* Keyed on the value, so a count that changes ticks in rather
                  than swapping digits in place. */}
              <span className="shero__tileNum" key={loading ? '–' : tile.count}>
                {loading ? '–' : tile.count}
              </span>
              <span className="shero__tileHint">{tile.hint}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
