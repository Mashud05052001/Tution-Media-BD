import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/** Whether a location is the bid sheet drawn over another page. */
function isOverlay(state: unknown): boolean {
  return Boolean((state as { background?: unknown } | null)?.background)
}

/**
 * Where the window should be after a navigation.
 *
 * BrowserRouter leaves scroll alone, so a tap on a tab from the bottom of a
 * long list opened the next page at the same depth — halfway down a screen
 * the reader had never seen, which read as the app jumping rather than
 * moving. Now:
 *
 * - a new page (push or replace) starts at the top;
 * - Back and Forward are left to the browser, which restores the position the
 *   reader left — the one case where keeping it is the point;
 * - a link to `#post-12` scrolls that card into view once it has rendered;
 * - opening or closing the bid sheet moves nothing, because the page under it
 *   never left.
 *
 * Only the path counts. Switching a tab rewrites `?tab=` and should not throw
 * the reader to the top of a list they are in the middle of.
 */
export default function ScrollManager() {
  const { pathname, hash, state } = useLocation()
  const type = useNavigationType()
  const overlay = isOverlay(state)
  const lastPath = useRef(pathname)
  const lastOverlay = useRef(overlay)

  useLayoutEffect(() => {
    const moved = lastPath.current !== pathname
    const touchedOverlay = overlay || lastOverlay.current
    lastPath.current = pathname
    lastOverlay.current = overlay

    if (!moved || touchedOverlay || type === 'POP' || hash) return
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, type, hash, overlay])

  // A hash target usually arrives with the data, after this first runs, so
  // keep looking for a moment rather than giving up on the first frame.
  useEffect(() => {
    if (!hash) return
    let tries = 0
    let frame = 0
    const seek = () => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (target) {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' })
      } else if (tries++ < 90) {
        frame = requestAnimationFrame(seek)
      }
    }
    seek()
    return () => cancelAnimationFrame(frame)
  }, [hash, pathname])

  return null
}
