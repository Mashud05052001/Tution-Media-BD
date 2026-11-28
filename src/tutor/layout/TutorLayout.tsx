import { Suspense, useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import TopBar from '@/shared/components/TopBar/TopBar'
import BottomNav from '@/shared/components/BottomNav/BottomNav'
import { NotificationsProvider } from '@/shared/chrome/NotificationsProvider'
import { useAuth } from '@/shared/auth/AuthProvider'
import { preloadRole } from '@/routes'

const LINKS = [
  { to: '/tutor/tuitions', label: 'Find Tuitions' },
  // My Bids is the three states — pending, rejected, accepted — so there is
  // no second tab for "what happened"; the bell carries the rest.
  { to: '/tutor/bids', label: 'My Bids' },
]

export default function TutorLayout() {
  const { user, loading } = useAuth()
  const location = useLocation()

  // Tints every card on this side of the app — see --card-tint in index.css.
  // Cleared on the way out so the landing and login pages, which belong to
  // neither role, fall back to the neutral ink shadow.
  useEffect(() => {
    document.documentElement.dataset.role = 'tutor'
    return () => {
      delete document.documentElement.dataset.role
    }
  }, [])

  // Wait for the stored token to be checked before deciding.
  // Fetch the other tabs' code while this one is being read, so the first
  // tap on each of them moves at once instead of waiting on a download.
  const signedIn = user?.role === 'tutor'
  useEffect(() => (signedIn ? preloadRole('tutor') : undefined), [signedIn])

  if (loading) return <div className="route-fallback" aria-hidden="true" />
  // Signed out: remember where they were going — a shared post, a bookmark —
  // so signing in lands there instead of on the home tab.
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search + location.hash)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  if (user.role !== 'tutor') return <Navigate to="/guardian/tuitions" replace />

  return (
    <NotificationsProvider>
      <TopBar role="tutor" roleLabel="Tutor" links={LINKS} profilePath="/tutor/profile" />
      <Suspense fallback={<div className="route-fallback route-fallback--inner" aria-hidden="true" />}>
        <Outlet />
      </Suspense>
      <BottomNav role="tutor" />
    </NotificationsProvider>
  )
}
