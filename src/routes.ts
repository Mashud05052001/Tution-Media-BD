/**
 * Where every page's chunk comes from, kept apart from App so a layout can
 * warm its own pages without importing the router that renders it.
 *
 * `import()` is memoised by the bundler — calling a loader twice returns the
 * same promise — so preloading here and `lazy()` in App share one download.
 */

export const load = {
  landing: () => import('@/shared/pages/Landing/Landing'),
  login: () => import('@/shared/pages/Login/Login'),
  notFound: () => import('@/shared/pages/NotFound/NotFound'),
  messages: () => import('@/shared/pages/Messages/Messages'),
  support: () => import('@/shared/pages/Info/Support'),
  faq: () => import('@/shared/pages/Info/Faq'),
  legal: () => import('@/shared/pages/Info/Legal'),

  tutorLayout: () => import('@/tutor/layout/TutorLayout'),
  findTuitions: () => import('@/tutor/pages/FindTuitions/FindTuitions'),
  bidPreview: () => import('@/tutor/pages/BidPreview/BidPreview'),
  myBids: () => import('@/tutor/pages/MyBids/MyBids'),
  tutorProfile: () => import('@/tutor/pages/Profile/TutorProfile'),
  teachingProfile: () => import('@/tutor/pages/TeachingProfile/TeachingProfile'),
  tutorReviews: () => import('@/tutor/pages/Reviews/Reviews'),

  guardianLayout: () => import('@/guardian/layout/GuardianLayout'),
  myTuitions: () => import('@/guardian/pages/MyTuitions/MyTuitions'),
  tuitionBids: () => import('@/guardian/pages/TuitionBids/TuitionBids'),
  postTuition: () => import('@/guardian/pages/PostTuition/PostTuition'),
  guardianProfile: () => import('@/guardian/pages/Profile/GuardianProfile'),
  guardianSettings: () => import('@/guardian/pages/Settings/Settings'),
}

const ROLE_PAGES = {
  tutor: [load.findTuitions, load.myBids, load.messages, load.tutorProfile, load.bidPreview, load.teachingProfile, load.tutorReviews],
  guardian: [load.myTuitions, load.postTuition, load.messages, load.guardianProfile, load.tuitionBids, load.guardianSettings],
}

/**
 * Fetch the rest of a role's pages once the current one has painted.
 *
 * Splitting routes kept the landing page light, but it also meant the first
 * tap on each tab waited on a download before anything moved — the page went
 * blank, then arrived. Signed in, the rest of the app is a few dozen kilobytes
 * and almost certain to be visited, so it is fetched while the reader is
 * still looking at the first screen. Idle time only, so it never competes
 * with that screen's own data.
 */
export function preloadRole(role: keyof typeof ROLE_PAGES): () => void {
  const run = () => {
    for (const loader of ROLE_PAGES[role]) void loader().catch(() => undefined)
  }

  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(run, { timeout: 2500 })
    return () => window.cancelIdleCallback(id)
  }
  const id = setTimeout(run, 1200)
  return () => clearTimeout(id)
}

/**
 * Start the current URL's code downloading at boot, all at once.
 *
 * Nested lazy routes load one after another: the layout chunk has to arrive
 * and render before React even asks for the page inside it. On a phone that
 * is a full extra round trip on the first visit. Asking for both at startup
 * — while auth and the first API calls are already in flight — puts them in
 * parallel. `import()` is memoised, so the router's later request for the
 * same chunk resolves immediately.
 */
export function preloadPath(pathname: string): void {
  const pick: [RegExp, (() => Promise<unknown>)[]][] = [
    [/^\/tutor\/(tuitions)?\/?$/, [load.tutorLayout, load.findTuitions]],
    [/^\/tutor\/bid\//, [load.tutorLayout, load.bidPreview]],
    [/^\/tutor\/bids/, [load.tutorLayout, load.myBids]],
    [/^\/tutor\/messages/, [load.tutorLayout, load.messages]],
    [/^\/tutor\/profile/, [load.tutorLayout, load.tutorProfile]],
    [/^\/tutor\/setup/, [load.tutorLayout, load.teachingProfile]],
    [/^\/tutor\/reviews/, [load.tutorLayout, load.tutorReviews]],
    [/^\/guardian\/(tuitions)?\/?$/, [load.guardianLayout, load.myTuitions]],
    [/^\/guardian\/bids\//, [load.guardianLayout, load.tuitionBids]],
    [/^\/guardian\/post/, [load.guardianLayout, load.postTuition]],
    [/^\/guardian\/messages/, [load.guardianLayout, load.messages]],
    [/^\/guardian\/profile/, [load.guardianLayout, load.guardianProfile]],
    [/^\/guardian\/settings/, [load.guardianLayout, load.guardianSettings]],
    [/^\/(login|signup)/, [load.login]],
    [/^\/support/, [load.support]],
    [/^\/faq/, [load.faq]],
    [/^\/(terms|privacy)/, [load.legal]],
    [/^\/$/, [load.landing]],
  ]
  const match = pick.find(([re]) => re.test(pathname))
  for (const loader of match?.[1] ?? []) void loader().catch(() => undefined)
}
