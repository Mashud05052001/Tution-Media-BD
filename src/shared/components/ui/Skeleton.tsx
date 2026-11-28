import './Skeleton.css'

interface Props {
  /** How many placeholder cards. Roughly what the list usually holds. */
  count?: number
  /** Lay them out in the same grid the real cards will use. */
  className?: string
}

/**
 * Placeholder cards in the shape of the ones on their way.
 *
 * A centred "Loading…" was replaced by content several hundred pixels taller,
 * so every first visit painted twice and the page jumped under the reader's
 * thumb. A skeleton holds roughly the right space, and the real cards fade in
 * over it.
 */
export default function SkeletonCards({ count = 3, className = '' }: Props) {
  return (
    <div className={`skelc ${className}`} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skelc__card" aria-hidden="true">
          <div className="skelc__head">
            <span className="skel skelc__avatar" />
            <div className="skelc__lines">
              <span className="skel skelc__title" />
              <span className="skel skelc__meta" />
            </div>
            <span className="skel skelc__price" />
          </div>
          <div className="skelc__chips">
            <span className="skel skelc__chip" />
            <span className="skel skelc__chip" />
            <span className="skel skelc__chip skelc__chip--short" />
          </div>
          <div className="skelc__foot">
            <span className="skel skelc__meta" />
            <span className="skel skelc__btn" />
          </div>
        </div>
      ))}
    </div>
  )
}
