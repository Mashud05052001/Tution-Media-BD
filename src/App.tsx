import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { Location } from 'react-router-dom'
import { load } from '@/routes'
import ScrollManager from '@/shared/chrome/ScrollManager'

/**
 * Every route is split out, so opening the landing page no longer downloads
 * the guardian post form, the tutor setup form and both boards with it. The
 * loaders live in routes.ts so a signed-in layout can warm the rest of its
 * pages in the background — see preloadRole.
 */
const Landing = lazy(load.landing)
const Login = lazy(load.login)
const NotFound = lazy(load.notFound)
const Support = lazy(load.support)
const Faq = lazy(load.faq)
const Terms = lazy(() => load.legal().then((m) => ({ default: m.Terms })))
const Privacy = lazy(() => load.legal().then((m) => ({ default: m.Privacy })))

/** One screen for both roles. */
const Messages = lazy(load.messages)

const TutorLayout = lazy(load.tutorLayout)
const FindTuitions = lazy(load.findTuitions)
const BidPreview = lazy(load.bidPreview)
/** The same chunk, entered at the overlay-only export. */
const BidSheet = lazy(() => load.bidPreview().then((m) => ({ default: m.BidSheet })))
const MyBids = lazy(load.myBids)
const TutorProfile = lazy(load.tutorProfile)
const TeachingProfile = lazy(load.teachingProfile)
const TutorReviews = lazy(load.tutorReviews)

const GuardianLayout = lazy(load.guardianLayout)
const MyTuitions = lazy(load.myTuitions)
const TuitionBids = lazy(load.tuitionBids)
const PostTuition = lazy(load.postTuition)
const GuardianProfile = lazy(load.guardianProfile)
const GuardianSettings = lazy(load.guardianSettings)

/** Holds page height while a chunk arrives, so the layout does not jump. */
function RouteFallback() {
  return <div className="route-fallback" aria-hidden="true" />
}

export default function App() {
  /**
   * The bid sheet is an overlay, not a destination.
   *
   * A link that opens it passes the page it was opened from as
   * `state.background`. The router then keeps rendering that page, and the
   * sheet is matched separately on top — so opening a post from My Bids shows
   * the post without replacing My Bids with the board underneath it, which is
   * what welding the sheet to the board used to do.
   *
   * Without a background — a bookmark, a shared link — nothing changes: the
   * route renders normally and brings its own backdrop.
   */
  const location = useLocation()
  const background = (location.state as { background?: Location } | null)?.background

  return (
    <Suspense fallback={<RouteFallback />}>
      <ScrollManager />
      <Routes location={background ?? location}>
        {/* shared */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        {/* One card does both now that Google is the only way in, so an old
            /signup link lands on the same place rather than a dead route. */}
        <Route path="/signup" element={<Login />} />
        <Route path="/support" element={<Support />} />
        <Route path="/faq" element={<Faq />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />

        {/* tutor — every child renders inside TutorLayout's top bar */}
        <Route path="/tutor" element={<TutorLayout />}>
          <Route index element={<Navigate to="/tutor/tuitions" replace />} />
          <Route path="tuitions" element={<FindTuitions />} />
          <Route path="bid/:id" element={<BidPreview />} />
          <Route path="bids" element={<MyBids />} />
          {/* My Bids absorbed the tutor's Updates page. Kept as a redirect so
              a bookmark, or a notification opened from an older session, still
              arrives somewhere rather than at Not Found. */}
          <Route path="updates" element={<Navigate to="/tutor/bids" replace />} />
          <Route path="messages" element={<Messages />} />
          <Route path="messages/:threadId" element={<Messages />} />
          <Route path="profile" element={<TutorProfile />} />
          <Route path="setup" element={<TeachingProfile />} />
          <Route path="reviews" element={<TutorReviews />} />
        </Route>

        {/* guardian */}
        <Route path="/guardian" element={<GuardianLayout />}>
          <Route index element={<Navigate to="/guardian/tuitions" replace />} />
          <Route path="tuitions" element={<MyTuitions />} />
          <Route path="bids/:id" element={<TuitionBids />} />
          <Route path="post" element={<PostTuition />} />
          {/* My Tuitions absorbed the guardian's Updates page, the way My
              Bids absorbed the tutor's. Kept as a redirect so a bookmark, or
              a notification opened from an older session, still arrives
              somewhere rather than at Not Found. */}
          <Route
            path="updates"
            element={<Navigate to="/guardian/tuitions?tab=hired" replace />}
          />
          <Route path="messages" element={<Messages />} />
          <Route path="messages/:threadId" element={<Messages />} />
          <Route path="profile" element={<GuardianProfile />} />
          <Route path="settings" element={<GuardianSettings />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>

      {background && (
        <Routes>
          <Route path="/tutor/bid/:id" element={<BidSheet />} />
        </Routes>
      )}
    </Suspense>
  )
}
