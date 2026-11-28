import { useCallback } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import BidModal from './components/BidModal'
import FindTuitions from '@/tutor/pages/FindTuitions/FindTuitions'
import { api } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { adaptTuition } from '@/shared/api/adapt'
import type { ApiTuition } from '@/shared/api/types'

/**
 * The bid sheet on its own, with nothing behind it.
 *
 * App lays this over whichever page the reader was on when they opened it —
 * the board, My Bids, the saved list — so "View post" shows the post without
 * moving them somewhere else first. It used to be welded to the board, which
 * meant opening a post from My Bids silently replaced that page with the home
 * board and left the reader to find their way back.
 *
 * Opening the sheet also used to wait on a fresh `/tuitions/:id` before
 * rendering anything, which on a slow connection is the whole of the delay —
 * and the record was already on screen, in the card that was just tapped. The
 * page hands it over through the link, so the sheet paints from that and the
 * request becomes a background refresh for the one thing that can have moved
 * since: the bid count.
 */
export function BidSheet() {
  const { id } = useParams()
  const { state } = useLocation()

  // Whatever the page passed through the link. Checked against the id in the
  // URL, so a stale history entry cannot put the wrong post in the sheet.
  const handed = (state as { post?: ApiTuition } | null)?.post
  const seed = handed && String(handed.id) === id ? handed : null

  const load = useCallback(
    (signal: AbortSignal) => api<ApiTuition>(`/tuitions/${id}`, { signal }),
    [id],
  )
  // Keyed, so coming back to a sheet opened earlier is instant too.
  const { data } = useAsync(load, { enabled: Boolean(id), key: `tuition:${id}` })

  if (!id) return <Navigate to="/tutor/tuitions" replace />

  // The fetched row wins once it lands; until then the handed-over one stands
  // in. A failed refresh over a row we already have is not worth closing the
  // sheet for, so only having neither leaves it shut.
  const post = data ?? seed
  if (!post) return null

  return <BidModal tuition={adaptTuition(post)} raw={post} />
}

/**
 * The same sheet, reached cold.
 *
 * Someone opening `/tutor/bid/42` from a bookmark or a shared link has no page
 * behind them, so the board stands in — otherwise the sheet would float over
 * an empty screen with nothing to close back to.
 */
export default function BidPreview() {
  return (
    <>
      <FindTuitions />
      <BidSheet />
    </>
  )
}
