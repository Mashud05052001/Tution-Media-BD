/**
 * Where a notification leads.
 *
 * One function, used by the bell and by the Updates feed, so a row cannot
 * mean one thing in the dropdown and another on the page. The API says what
 * happened (`kind`) rather than where to go, because routes are the client's
 * business — this is the only place that knows both.
 *
 * It always returns a destination. A row that announces something and then
 * does nothing when you press it is worse than one that takes you somewhere
 * roughly right, and Updates is always roughly right: it is the full feed plus
 * every arrangement the reader is in. Rows written before the API recorded a
 * kind or a post have been backfilled, but a future row with neither still
 * lands there rather than nowhere.
 */

import type { ApiNotification } from '@/shared/api/types'
import type { Role } from '@/shared/types'

export function notificationTarget(note: ApiNotification, role: Role): string {
  const home = role === 'tutor' ? '/tutor' : '/guardian'

  // A message always has a thread, and the thread is the only place the
  // reader could possibly want to land.
  if (note.kind === 'message' && note.thread_id != null) {
    return `${home}/messages/${note.thread_id}`
  }

  // A decision on a bid is the tutor's news, and My Bids is where it now
  // amounts to something: the tab names the outcome, and the anchor scrolls to
  // the row. A shortlist is still waiting, so it belongs under Pending.
  if (
    note.kind === 'bid_accepted' ||
    note.kind === 'bid_shortlisted' ||
    note.kind === 'bid_declined'
  ) {
    const tab =
      note.kind === 'bid_accepted'
        ? 'accepted'
        : note.kind === 'bid_declined'
          ? 'rejected'
          : 'pending'
    // Only a tutor receives these. A guardian reaching one anyway — a role
    // that changed under them — lands on their own Updates rather than a
    // route they do not have.
    if (role !== 'tutor') return '/guardian/tuitions?tab=hired'
    return note.post_id == null
      ? `/tutor/bids?tab=${tab}`
      : `/tutor/bids?tab=${tab}#post-${note.post_id}`
  }

  // A rating is about an arrangement, so it opens that arrangement. Before it
  // had a kind it fell through to the bid sheet for the post — a post the
  // tutor was already hired on, offering an "Update bid" form.
  if (note.kind === 'review' && role === 'tutor') {
    return note.post_id == null
      ? '/tutor/bids?tab=accepted'
      : `/tutor/bids?tab=accepted#post-${note.post_id}`
  }

  // A new bid is the guardian's news, and it belongs on that post's bid list.
  if (note.kind === 'bid_placed' && note.post_id != null) {
    return `/guardian/bids/${note.post_id}`
  }

  if (note.post_id != null) {
    return role === 'guardian'
      ? `/guardian/bids/${note.post_id}`
      : `/tutor/bid/${note.post_id}`
  }

  return role === 'tutor' ? '/tutor/bids' : '/guardian/tuitions'
}

/**
 * A one-word label for the row's dot colour, so a decline does not look like
 * a hire in the list.
 */
export function notificationTone(note: ApiNotification): string {
  switch (note.kind) {
    case 'bid_accepted':
    case 'review':
      return 'good'
    case 'bid_declined':
      return 'bad'
    case 'bid_shortlisted':
      return 'warn'
    case 'message':
      return 'chat'
    default:
      return 'info'
  }
}
