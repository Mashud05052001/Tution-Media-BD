// Builds tutorial/index.html from the chapter markdown + the flow definitions.
// Run:  node tutorial/_build.mjs      (from frontend/)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

const NAV = {
  '00': 'Start here',
  '01': 'How the app boots',
  '02': 'React fundamentals',
  '03': 'Routing',
  '04': 'Google login',
  '05': 'Auth context & guards',
  '06': 'The API client',
  '07': 'Data-fetching hooks',
  '08': 'Find Tuitions board',
  '09': 'Placing a bid',
  '10': 'Post a tuition',
  '11': 'Reviewing bids',
  '12': 'My Bids',
  '13': 'Messaging',
  '14': 'Notifications',
  '15': 'Adapt layer & shared UI',
  '16': 'Glossary',
}

const files = readdirSync(here)
  .filter((f) => /^\d\d-.*\.md$/.test(f))
  .sort()

const chapters = files.map((file) => {
  const n = file.slice(0, 2)
  return {
    id: 'ch' + n,
    n,
    nav: NAV[n] ?? file,
    file,
    md: readFileSync(join(here, file), 'utf8'),
  }
})

/* ------------------------------------------------------------------ *
 * Interactive flows. Each step is one hop in the real running app.
 * lane: browser | network | server
 * ------------------------------------------------------------------ */

const flows = {
  ch01: {
    title: 'From a typed URL to the first painted screen',
    steps: [
      {
        lane: 'network', file: 'GET /', title: 'The browser asks for the page',
        passes: 'one request, one HTML file',
        detail: 'A single-page app ships exactly one HTML document. Everything after this is JavaScript swapping the contents.',
      },
      {
        lane: 'browser', file: 'index.html', title: 'An empty div and one script tag',
        passes: '#root, /src/main.tsx',
        detail: 'Nothing is rendered yet. <code>#root</code> is the box React will fill; the module script is what fills it.',
        lang: 'html',
        code: '<body>\n  <div id="root"></div>\n  <script type="module" src="/src/main.tsx"></script>\n</body>',
      },
      {
        lane: 'browser', file: 'src/main.tsx', title: 'createRoot claims the div',
        passes: 'the real DOM element',
        detail: '<code>document.getElementById(\'root\')!</code> is plain browser JavaScript. The <code>!</code> is TypeScript: “this is not null”.',
        code: "createRoot(document.getElementById('root')!).render(\n  <StrictMode>\n    <BrowserRouter>\n      <AuthProvider>\n        <App />\n      </AuthProvider>\n    </BrowserRouter>\n  </StrictMode>,\n)",
      },
      {
        lane: 'browser', file: 'src/shared/auth/AuthProvider.tsx', title: 'The session is read from localStorage first',
        passes: 'tuitionbd.token, tuitionbd.me',
        detail: 'Lazy initial state (the <code>() =&gt;</code>) runs once. Seeding from cache means the layout can paint immediately instead of waiting a round trip on <code>/auth/me</code>.',
        code: "const [user, setUser] = useState<ApiMe | null>(() =>\n  getToken() ? readCachedUser() : null,\n)\nconst [loading, setLoading] = useState(() => Boolean(getToken()) && !readCachedUser())",
      },
      {
        lane: 'browser', file: 'src/App.tsx', title: 'Routes match the current URL',
        passes: 'location.pathname',
        detail: '<code>&lt;Routes&gt;</code> renders exactly one matching <code>&lt;Route&gt;</code>. For <code>/tutor/tuitions</code> that is <code>TutorLayout</code> with <code>FindTuitions</code> inside its <code>&lt;Outlet /&gt;</code>.',
        code: '<Route path="/tutor" element={<TutorLayout />}>\n  <Route index element={<Navigate to="/tutor/tuitions" replace />} />\n  <Route path="tuitions" element={<FindTuitions />} />\n  <Route path="bid/:id" element={<BidPreview />} />\n</Route>',
      },
      {
        lane: 'network', file: 'chunk fetch', title: 'The page’s own JS chunk is downloaded',
        passes: 'one lazy() chunk',
        detail: 'Every route is <code>lazy()</code>, so the landing page never downloads the post form or the bid board. <code>&lt;Suspense&gt;</code> holds the layout height while the chunk arrives.',
        code: "const FindTuitions = lazy(() => import('@/tutor/pages/FindTuitions/FindTuitions'))",
      },
      {
        lane: 'browser', file: 'src/tutor/layout/TutorLayout.tsx', title: 'The guard decides what renders',
        passes: 'user, loading from useAuth()',
        detail: 'Three checks in this order. <code>loading</code> must come first, or a valid session gets bounced to <code>/login</code> while <code>/auth/me</code> is still in flight.',
        code: "if (loading) return <div className=\"route-fallback\" aria-hidden=\"true\" />\nif (!user) return <Navigate to=\"/login\" replace />\nif (user.role !== 'tutor') return <Navigate to=\"/guardian/tuitions\" replace />",
      },
      {
        lane: 'network', file: 'GET /tuitions', title: 'The page starts its own fetches',
        passes: 'Authorization: Bearer …',
        detail: 'Because the session came from cache, this request and the <code>/auth/me</code> check run <strong>in parallel</strong> rather than one after the other.',
      },
    ],
  },

  ch03: {
    title: 'Clicking “Place bid” — one navigation, no page load',
    steps: [
      {
        lane: 'browser', file: 'components/TuitionCard.tsx', title: 'A Link, not an anchor',
        passes: 'to="/tutor/bid/42"',
        detail: 'It renders a real <code>&lt;a href&gt;</code> so right-click still works, but React Router intercepts the click.',
        code: '<Link className="btn btn--primary btn--sm" to={`/tutor/bid/${tuition.id}`}>\n  Place bid\n  <ArrowRight />\n</Link>',
      },
      {
        lane: 'browser', file: 'react-router-dom', title: 'history.pushState — the URL changes',
        passes: '/tutor/bid/42',
        detail: 'No request, no reload, no re-running the boot sequence. <code>BrowserRouter</code> notices and re-renders everything below it.',
      },
      {
        lane: 'browser', file: 'src/App.tsx', title: 'Routes re-match',
        passes: '/tutor → TutorLayout, bid/:id → BidPreview',
        detail: '<code>TutorLayout</code> is the <em>same component</em> as before, so React keeps it, <code>TopBar</code> and <code>BottomNav</code> mounted and untouched. Only the <code>&lt;Outlet /&gt;</code> contents change.',
      },
      {
        lane: 'browser', file: 'TutorLayout.tsx', title: 'The inner Suspense covers the gap',
        passes: 'fallback div',
        detail: 'This is why the bars do not flash. The outer <code>Suspense</code> in <code>App</code> would blank the whole screen; the inner one only blanks the outlet.',
        code: '<TopBar role="tutor" ... />\n<Suspense fallback={<div className="route-fallback route-fallback--inner" />}>\n  <Outlet />\n</Suspense>\n<BottomNav role="tutor" />',
      },
      {
        lane: 'browser', file: 'pages/BidPreview/BidPreview.tsx', title: 'useParams reads the id',
        passes: "{ id: '42' } — a string, always",
        detail: 'URLs are text, so route params are never numbers. Anywhere the API wants a number, the code converts: <code>Number(id)</code>.',
        code: "const { id } = useParams()\nconst load = useCallback(() => api<ApiTuition>(`/tuitions/${id}`), [id])\nconst { data, loading, error } = useAsync(load, Boolean(id))",
      },
      {
        lane: 'network', file: 'GET /tuitions/42', title: 'The sheet’s data is fetched',
        passes: 'Bearer token',
        detail: 'The board underneath comes straight from <code>useAsync</code>’s cache, so only this one request goes out.',
      },
      {
        lane: 'browser', file: 'BidPreview.tsx', title: 'The board renders again, with the sheet over it',
        passes: 'adaptTuition(data), raw data',
        detail: 'The modal is a <strong>route</strong>, so Back closes it and the URL can be shared. Closing is just a <code>&lt;Link to="/tutor/tuitions"&gt;</code>.',
        code: '<>\n  <FindTuitions />\n  {!loading && !error && data && (\n    <BidModal tuition={adaptTuition(data)} raw={data} />\n  )}\n</>',
      },
    ],
  },

  ch04: {
    title: 'Sign in with Google — browser to Google to FastAPI and back',
    steps: [
      {
        lane: 'browser', file: 'src/shared/pages/Login/Login.tsx', title: 'The card renders over the landing page',
        passes: 'role state = "guardian"',
        detail: '<code>/login</code> is a real route. The dark scrim is a <code>&lt;Link to="/"&gt;</code>, so dismissing it is navigation rather than state.',
        code: "const { google } = useAuth()\nconst [role, setRole] = useState<ApiRole>('guardian')\nconst [error, setError] = useState<string | null>(null)\nconst [busy, setBusy] = useState(false)",
      },
      {
        lane: 'browser', file: 'src/shared/auth/GoogleButton.tsx', title: 'Google’s script loads — once, ever',
        passes: 'https://accounts.google.com/gsi/client',
        detail: 'A module-level promise. However many buttons mount, and however many times StrictMode double-runs the effect, the script tag is added once.',
        code: "let loading: Promise<void> | null = null\n\nfunction loadScript(): Promise<void> {\n  if (loading) return loading\n  loading = new Promise((resolve, reject) => {\n    if (window.google?.accounts?.id) { resolve(); return }\n    const script = document.createElement('script')\n    script.src = SCRIPT_SRC\n    script.onload = () => resolve()\n    script.onerror = () => reject(new Error('Could not load Google sign-in'))\n    document.head.appendChild(script)\n  })\n  return loading\n}",
      },
      {
        lane: 'browser', file: 'GoogleButton.tsx', title: 'initialize — with a callback that reads through a ref',
        passes: 'VITE_GOOGLE_CLIENT_ID',
        detail: 'Google keeps whatever function you hand it, forever. Passing <code>onCredential</code> directly would freeze the <code>role</code> from the first render. The ref is re-assigned every render, so the callback always reaches the current handler.',
        code: "const handler = useRef(onCredential)\nhandler.current = onCredential\n\nwindow.google.accounts.id.initialize({\n  client_id: CLIENT_ID,\n  callback: (response) => {\n    if (response.credential) handler.current(response.credential)\n  },\n})",
      },
      {
        lane: 'browser', file: 'GoogleButton.tsx', title: 'renderButton draws into a ref’d div',
        passes: 'host.current, a clamped pixel width',
        detail: 'Google renders an iframe at a fixed width, so the container width is clamped into 200–400 and redrawn on resize. <code>replaceChildren()</code> first, because <code>renderButton</code> appends.',
        code: "const available = parent.clientWidth || MIN_WIDTH\nconst width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, available)))\n\nparent.replaceChildren()\nwindow.google.accounts.id.renderButton(parent, {\n  type: 'standard', theme: 'outline', size: 'large', text, width,\n})",
      },
      {
        lane: 'browser', file: 'Google’s popup', title: 'The user picks an account',
        passes: 'nothing of ours',
        detail: 'This happens entirely inside Google’s iframe and popup. Your app never sees a password.',
      },
      {
        lane: 'browser', file: 'GoogleButton.tsx → Login.tsx', title: 'Google hands back an ID token',
        passes: 'credential: "eyJhbGciOiJSUzI1NiIs…"',
        detail: 'A JWT Google signed. Readable by anyone, forgeable by nobody. The button forwards it and nothing else.',
        code: "async function withGoogle(credential: string) {\n  setError(null)\n  setBusy(true)\n  try {\n    const token = await google(credential, role)\n    ...",
      },
      {
        lane: 'browser', file: 'src/shared/auth/AuthProvider.tsx', title: 'google() posts it to your API',
        passes: '{ credential, role }',
        detail: '<code>role</code> is sent every time but only ever used for an account that does not exist yet. An existing account keeps the role it has — enforced by the API, not trusted from here.',
        code: "const google = useCallback(\n  (credential: string, role?: ApiRole) =>\n    api<ApiToken>('/auth/google', {\n      method: 'POST',\n      body: role ? { credential, role } : { credential },\n    }).then(adopt),\n  [adopt],\n)",
      },
      {
        lane: 'network', file: 'POST /auth/google', title: 'Across the wire',
        passes: 'Content-Type: application/json',
        detail: 'No <code>Authorization</code> header — there is no session yet. <code>client.ts</code> adds that header only when a token exists.',
        lang: 'json',
        code: '{\n  "credential": "eyJhbGciOiJSUzI1NiIsImtpZCI6Ijgz…",\n  "role": "tutor"\n}',
      },
      {
        lane: 'server', file: 'backend/app/google_auth.py', title: 'Four checks against Google’s own keys',
        passes: 'signature · audience · issuer · expiry',
        detail: 'Signature stops a hand-written token. <code>audience</code> stops a real token minted for a <em>different app</em>. <code>iss</code> stops a token signed by someone else. <code>exp</code> stops a replay.',
        lang: 'python',
        code: 'key = _client().get_signing_key_from_jwt(credential).key\nclaims = jwt.decode(\n    credential,\n    key,\n    algorithms=["RS256"],\n    # A token minted for someone else\'s app must not work here.\n    audience=settings.google_client_id,\n    options={"require": ["exp", "iat", "aud", "iss", "sub"]},\n)',
      },
      {
        lane: 'server', file: 'backend/app/routers/auth.py', title: 'Tutors must hold a .ac.bd address',
        passes: 'the email inside the signed token',
        detail: 'Checked on the address Google signed, never on anything the browser claimed. The note on the login card is courtesy; this is the rule.',
        lang: 'python',
        code: 'def _require_institutional_email(email: str) -> None:\n    """Enforced here rather than in the browser: the check is on the address\n    inside the token Google signed, so a caller cannot choose what it sees."""\n    if not is_institutional_email(email):\n        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tutor accounts need …")',
      },
      {
        lane: 'server', file: 'backend/app/routers/auth.py', title: 'Look up by Google’s sub, or create the account',
        passes: 'identity.sub',
        detail: 'Keyed on <code>sub</code>, not email: an address can be reassigned between people, a <code>sub</code> cannot. The email is refreshed on every sign-in so it never goes stale.',
        lang: 'python',
        code: 'user = db.scalar(select(User).where(User.google_sub == identity.sub))\n\nif user is not None:\n    if user.role is Role.tutor:\n        _require_institutional_email(identity.email)\n    user.email = identity.email\n    db.commit()\n    return _issue(user)\n\nuser = User(full_name=identity.name or identity.email.split("@")[0],\n            role=body.role, email=identity.email, google_sub=identity.sub)\ndb.add(user); db.flush(); db.add(_profile_for(user)); db.commit()\nreturn _issue(user, is_new=True)',
      },
      {
        lane: 'server', file: 'backend/app/security.py', title: 'Your own 30-day token is issued',
        passes: 'sub, role, iat, exp — signed with JWT_SECRET',
        detail: 'Google’s token proved identity once. From here the app carries <em>its</em> token, which knows about <code>user_id</code> and <code>role</code> — concepts Google has never heard of.',
        lang: 'python',
        code: 'def create_access_token(user_id: int, role: str) -> str:\n    now = datetime.now(timezone.utc)\n    payload = {\n        "sub": str(user_id),\n        "role": role,\n        "iat": int(now.timestamp()),\n        "exp": int((now + TOKEN_TTL).timestamp()),\n    }\n    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)',
      },
      {
        lane: 'network', file: '200 OK', title: 'The response comes back',
        passes: 'is_new tells new from returning',
        detail: 'Only the API knows whether that row already existed. Guessing it from the role sent almost every returning user to the set-up wizard — which is why it is on the token now.',
        lang: 'json',
        code: '{\n  "access_token": "eyJhbGciOiJIUzI1NiIs…",\n  "token_type": "bearer",\n  "role": "tutor",\n  "user_id": 42,\n  "is_new": true\n}',
      },
      {
        lane: 'browser', file: 'AuthProvider.tsx — adopt()', title: 'Store the token, then ask who it belongs to',
        passes: 'localStorage → GET /auth/me → setUser',
        detail: 'Order matters: the token has to be in storage before <code>/auth/me</code> goes out, because <code>client.ts</code> reads it per call. <code>setUser</code> is the moment the whole app changes.',
        code: "const adopt = useCallback(async (token: ApiToken): Promise<ApiToken> => {\n  setToken(token.access_token)\n  const me = await api<ApiMe>('/auth/me')\n  setUser(me)\n  writeCachedUser(me)\n  return token\n}, [])",
      },
      {
        lane: 'browser', file: 'Login.tsx', title: 'Where you land depends on is_new',
        passes: 'token.is_new, token.role',
        detail: '<code>token.role</code>, not the local radio: a returning tutor who idly clicked “I am a guardian” is still a tutor. <code>replace: true</code> so Back does not return to the login card.',
        code: "const destination = token.is_new ? FIRST_STOP[token.role] : HOME[token.role]\nnavigate(destination, { replace: true })\n\n// FIRST_STOP = { tutor: '/tutor/setup',    guardian: '/guardian/post' }\n// HOME       = { tutor: '/tutor/tuitions', guardian: '/guardian/tuitions' }",
      },
      {
        lane: 'browser', file: 'TutorLayout.tsx', title: 'The guard now passes, and the app opens',
        passes: 'user.role === "tutor"',
        detail: '<code>setUser</code> re-rendered every consumer of the auth context. The layout stops redirecting, the chunk for <code>/tutor/setup</code> loads, and <code>finally { setBusy(false) }</code> runs on a component already unmounting — which React handles fine.',
      },
    ],
  },

  ch06: {
    title: 'What api() does to one request',
    steps: [
      {
        lane: 'browser', file: 'any component', title: 'The call site stays tiny',
        passes: 'path + options',
        detail: 'Twelve decisions live in one file so no component has to repeat them.',
        code: "api<ApiTuition[]>('/tuitions', {\n  signal,\n  params: { area: areas, sort, limit: 30 },\n})",
      },
      {
        lane: 'browser', file: 'src/shared/api/client.ts', title: 'Base URL — and a refusal to guess',
        passes: 'import.meta.env.VITE_API_URL',
        detail: 'Vite inlines this <strong>at build time</strong>. In production a missing value is an error, not a localhost fallback — otherwise every visitor’s browser quietly calls their own machine.',
        code: "const configured = import.meta.env.VITE_API_URL as string | undefined\nconst BASE = configured ?? (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '')",
      },
      {
        lane: 'browser', file: 'client.ts — buildUrl', title: 'Query params, including repeated keys',
        passes: '?area=Zindabazar&area=Mirabazar',
        detail: 'Empty values are dropped, so a caller can pass every possible filter and let this decide what is actually a filter. Arrays <code>append</code>, which is how FastAPI receives a list.',
        code: "if (value === undefined || value === '') continue\nif (Array.isArray(value)) {\n  // FastAPI reads repeated keys as a list.\n  value.forEach((v) => url.searchParams.append(key, v))\n} else {\n  url.searchParams.set(key, String(value))\n}",
      },
      {
        lane: 'browser', file: 'client.ts — api()', title: 'Headers attached conditionally',
        passes: 'Authorization: Bearer …',
        detail: 'Spreading <code>{}</code> adds nothing, so each header appears only when it applies. The token is read <em>per call</em>, which is why the very next request after sign-in already carries it.',
        code: "headers: {\n  ...(body ? { 'Content-Type': 'application/json' } : {}),\n  ...(token ? { Authorization: `Bearer ${token}` } : {}),\n},\nbody: body ? JSON.stringify(body) : undefined,",
      },
      {
        lane: 'network', file: 'the wire', title: 'CORS decides whether it even arrives',
        passes: 'Origin: your frontend',
        detail: 'Frontend and API are on different origins, so the browser blocks the request unless the server opts in. <code>allow_credentials</code> is off because this API authenticates from a header, never a cookie.',
        lang: 'python',
        code: 'app.add_middleware(\n    CORSMiddleware,\n    allow_origins=_cors_origins,\n    allow_credentials=not _allow_any_origin,\n    allow_methods=["*"],\n    allow_headers=["*"],\n)',
      },
      {
        lane: 'server', file: 'backend/app/deps.py', title: 'The token is decoded and the user loaded',
        passes: 'payload["sub"] → User',
        detail: 'A bad or expired token is a 401 here. Role endpoints add one more dependency — <code>current_tutor</code> answers <code>403 Tutors only</code>.',
        lang: 'python',
        code: 'payload = decode_access_token(creds.credentials)\nif payload is None:\n    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")\n\nuser = _load_user(db, int(payload["sub"]))\nif user is None:\n    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User no longer exists")',
      },
      {
        lane: 'browser', file: 'client.ts', title: 'If fetch itself rejected: probe /health',
        passes: 'a second, simpler question',
        detail: 'A CORS block, a dead server and a DNS failure are indistinguishable from inside <code>fetch</code>. If <code>/health</code> answers, the API is up and <em>this</em> request was stopped on its way there.',
        code: "let reachable = false\ntry {\n  const probe = await fetch(`${BASE}/health`, { method: 'GET' })\n  reachable = probe.ok\n} catch { reachable = false }\n\nif (!navigator.onLine) {\n  throw new ApiError(0, 'You appear to be offline. Check your connection and try again.')\n}",
      },
      {
        lane: 'browser', file: 'client.ts', title: '204 returns early; errors become ApiError',
        passes: 'status + message',
        detail: 'A 204 has no body, so <code>res.json()</code> would throw. FastAPI puts the message in <code>detail</code> — a string for <code>HTTPException</code>, a list for a validation failure.',
        code: "if (res.status === 204) return undefined as T\n\nif (!res.ok) {\n  const detail = data?.detail\n  const message =\n    typeof detail === 'string'\n      ? detail\n      : Array.isArray(detail)\n        ? (detail[0]?.msg ?? 'Request failed')\n        : `Request failed (${res.status})`\n  throw new ApiError(res.status, message)\n}",
      },
      {
        lane: 'browser', file: 'the call site', title: 'The status is what callers branch on',
        passes: 'err.status',
        detail: 'A 401 ends the session. A <code>status: 0</code> means the request never arrived — a tunnel, not a logout. Treating those the same signed people out whenever their connection hiccuped.',
        code: "if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {\n  setToken(null)\n  writeCachedUser(null)\n  clearAsyncCache()\n  if (!cancelled) setUser(null)\n}",
      },
    ],
  },

  ch07: {
    title: 'Two filter clicks, one correct result — how useAsync wins the race',
    steps: [
      {
        lane: 'browser', file: 'pages/FindTuitions/FindTuitions.tsx', title: 't=0ms — the tutor ticks “Zindabazar”',
        passes: 'areas: ["Zindabazar"]',
        detail: 'The filter object changes, so <code>loadBoard</code> is rebuilt and <code>useAsync</code>’s effect re-runs.',
        code: "const loadBoard = useCallback(\n  (signal: AbortSignal) =>\n    api<ApiTuition[]>('/tuitions', { signal, params: { area: areas, /* … */ } }),\n  [areas, curricula, timeOfDay, minBudget, q, sort],\n)",
      },
      {
        lane: 'browser', file: 'src/shared/api/hooks.ts', title: 'Request A takes id 1',
        passes: 'latest.current = 1',
        detail: 'A ref, not state — bumping it must not cause a render, and it must be readable at the moment a promise resolves rather than frozen in a closure.',
        code: "const id = ++latest.current\nconst controller = new AbortController()\nsetRefreshing(true)\nsetError(null)",
      },
      {
        lane: 'network', file: 'GET /tuitions?area=Zindabazar', title: 'Request A is in flight',
        passes: 'signal attached',
        detail: 'Slow connection. This one is going to take 800ms.',
      },
      {
        lane: 'browser', file: 'FindTuitions.tsx', title: 't=50ms — they tick “Mirabazar” instead',
        passes: 'areas: ["Mirabazar"]',
        detail: 'Clicking a filter is <strong>not</strong> debounced. One click is one decided intent, so it fetches at once. Only the typed search box goes through <code>useDebounced</code>.',
        code: "// Only the typed query is debounced. Clicking a filter is a single, decided\n// action and should fetch at once.\nconst q = useDebounced(filters.q.trim(), 300)",
      },
      {
        lane: 'browser', file: 'hooks.ts — cleanup', title: 'Request A is aborted',
        passes: 'controller.abort()',
        detail: 'React runs the previous effect’s cleanup before the new one. This genuinely cancels the HTTP request — bandwidth saved, and one fewer request against the API’s rate limit.',
        code: 'return () => controller.abort()',
      },
      {
        lane: 'browser', file: 'hooks.ts', title: 'Request B takes id 2',
        passes: 'latest.current = 2',
        detail: 'The key changed too, so the cache is consulted for this exact filter combination. If it has been seen before, those rows paint instantly while B refreshes behind them.',
        code: "const board = useAsync(loadBoard, {\n  key: `board:${JSON.stringify([areas, curricula, timeOfDay, minBudget, q, sort])}`,\n})",
      },
      {
        lane: 'network', file: 'GET /tuitions?area=Mirabazar', title: 't=300ms — B comes back first',
        passes: '12 rows',
        detail: 'id 2 matches <code>latest.current</code>, so it is displayed. The cache is written for its key.',
        code: '.then((value) => {\n  if (key !== undefined) cache.set(key, value)\n  if (latest.current === id) {\n    setData(value)\n    setError(null)\n  }\n})',
      },
      {
        lane: 'network', file: 'GET /tuitions?area=Zindabazar', title: 't=800ms — A limps in anyway',
        passes: '31 rows, now wrong',
        detail: 'The abort does not always land in time. The id guard is the second line of defence: id 1 ≠ 2, so the result is cached under its own key and <strong>not</strong> displayed. Without this, the screen would show Zindabazar results while the UI says Mirabazar.',
      },
      {
        lane: 'browser', file: 'FindTuitions.tsx', title: 'The list never blanked',
        passes: 'loading = refreshing && data === null',
        detail: 'The page branches on <code>loading</code>, never <code>refreshing</code>. So a filter change swaps the rows in place instead of flashing a skeleton and reflowing twice.',
        code: "return { data, loading: refreshing && data === null, refreshing, error, reload, mutate }",
      },
    ],
  },

  ch08: {
    title: 'Tapping the bookmark star — optimistic, with a revert',
    steps: [
      {
        lane: 'browser', file: 'components/TuitionCard.tsx', title: 'Work out the new state first',
        passes: 'next = !tuition.saved',
        detail: 'The card owns no state. It computes what the answer should be and reports it upward.',
        code: 'async function toggleSaved() {\n  const next = !tuition.saved\n  onSavedChange?.(tuition.id, next)',
      },
      {
        lane: 'browser', file: 'pages/FindTuitions/FindTuitions.tsx', title: 'The board patches exactly one row',
        passes: 'id (string) + saved (boolean)',
        detail: 'The card carries the adapted, string-typed id; the cached rows are raw API shape with a number id — hence <code>String(t.id)</code>. Untouched rows are returned as-is, so React can skip re-rendering those cards.',
        code: 'const applySaved = useCallback(\n  (id: string, saved: boolean) => {\n    mutateBoard((current) =>\n      (current ?? []).map((t) => (String(t.id) === id ? { ...t, saved } : t)),\n    )\n  },\n  [mutateBoard],\n)',
      },
      {
        lane: 'browser', file: 'the screen', title: 'The star flips — under a millisecond',
        passes: 'no waiting',
        detail: 'This is the whole point. On a slow connection in Sylhet, 200ms of nothing is the difference between an app that feels alive and one that feels broken.',
      },
      {
        lane: 'network', file: 'POST / DELETE /tuitions/42/save', title: 'Only now does the request go out',
        passes: 'method follows the intent',
        detail: 'POST to save, DELETE to unsave. Both answer <code>204 No Content</code> — nothing to read back, nothing to reconcile.',
        code: "await api(`/tuitions/${tuition.id}/save`, { method: next ? 'POST' : 'DELETE' })",
      },
      {
        lane: 'browser', file: 'TuitionCard.tsx', title: 'If it failed, put it back',
        passes: '!next',
        detail: 'The star visibly snaps back, which is its own error message. A banner for a failed bookmark would be more disruptive than the problem — so this logs and moves on.',
        code: "} catch (err) {\n  onSavedChange?.(tuition.id, !next)\n  console.error('[board] could not change the bookmark', err)\n}",
      },
    ],
  },

  ch09: {
    title: 'Submitting a bid from the sheet',
    steps: [
      {
        lane: 'browser', file: 'pages/BidPreview/components/BidModal.tsx', title: 'The amount is state, stored as a string',
        passes: 'raw.my_bid?.amount ?? raw.budget',
        detail: 'Stored as text, not a number: clearing a numeric field gives <code>0</code> and the user cannot delete it. Seeded from an existing bid when there is one, so this doubles as the edit form.',
        code: "const [amount, setAmount] = useState(String(raw.my_bid?.amount ?? raw.budget))\nconst [message, setMessage] = useState(raw.my_bid?.message ?? '')",
      },
      {
        lane: 'browser', file: 'BidModal.tsx', title: 'Four things derive from it, live',
        passes: 'value · valid · delta · presets',
        detail: 'This is why the input is <strong>controlled</strong>. None of these is stored; all four recompute on every keystroke.',
        code: "const value = Number(amount.replace(/,/g, ''))\nconst valid = Number.isFinite(value) && value >= 500 && value <= 100000\nconst delta = value - raw.budget\nconst presets = [raw.budget - 500, raw.budget, raw.budget + 500].filter((n) => n >= 500)",
      },
      {
        lane: 'browser', file: 'BidModal.tsx', title: 'preventDefault, or the whole app reloads',
        passes: 'the submit event',
        detail: 'An HTML form’s default is a full page navigation. Every submit handler in this codebase starts with this line.',
        code: 'async function submit(event: React.FormEvent) {\n  event.preventDefault()\n  if (!valid) return\n  setError(null)\n  setBusy(true)',
      },
      {
        lane: 'network', file: 'POST /tuitions/42/bids', title: 'Empty message becomes null, not ""',
        passes: '{ amount, message }',
        detail: 'The API models “no message” as <code>null</code>. Sending the right one keeps the column clean and matches <code>ApiBid.message: string | null</code>.',
        lang: 'json',
        code: '{\n  "amount": 5500,\n  "message": "SUST CSE, 3 years teaching HSC physics. I live in Tilagarh."\n}',
      },
      {
        lane: 'server', file: 'backend — Pydantic + the router', title: 'The server validates again',
        passes: 'the rule that actually binds',
        detail: 'The client’s <code>500 … 100000</code> check is a convenience so nobody waits a round trip to be told 50 taka is too low. If the two ever disagree, the API wins and its <code>detail</code> is what the user reads.',
      },
      {
        lane: 'browser', file: 'BidModal.tsx', title: 'Success → My Bids, with replace',
        passes: "navigate('/tutor/bids', { replace: true })",
        detail: 'Not back to the board — the bid now lives on My Bids. <code>replace</code> so Back cannot return to a filled-in form that would post a duplicate.',
        code: "    navigate('/tutor/bids', { replace: true })\n  } catch (err) {\n    setError(err instanceof ApiError ? err.message : 'Could not reach the server')\n  } finally {\n    setBusy(false)\n  }\n}",
      },
    ],
  },

  ch10: {
    title: 'Posting a tuition — four steps, twenty fields, almost no state',
    steps: [
      {
        lane: 'network', file: 'GET /profiles/guardian', title: 'The form waits for the saved profile',
        passes: 'area, default_address, phone',
        detail: '<code>defaultValue</code> is only read on the first render, so the defaults have to be right on first paint. A guardian posting their second tuition should not retype their address.',
        code: "const profile = useAsync(loadProfile, { key: 'profile:guardian' })\nif (profile.loading) return <main className=\"page gpost\">…Loading…</main>\nconst saved = profile.data",
      },
      {
        lane: 'browser', file: 'pages/PostTuition/PostTuition.tsx', title: 'Uncontrolled: the DOM holds the values',
        passes: 'name + defaultValue',
        detail: 'No <code>value</code>, no <code>onChange</code>, no re-render per keystroke. Nothing on screen depends on these until submit, so controlling them would buy nothing and cost twenty state hooks.',
        code: '<input\n  className="gpost__combo"\n  name="area"\n  list="area-options"\n  defaultValue={saved?.area ?? \'\'}\n  placeholder="Start typing your area"\n/>',
      },
      {
        lane: 'browser', file: 'PostTuition.tsx', title: 'The only real state is the list of student ids',
        passes: '[1, 2]',
        detail: '<code>key={id}</code> is stable, so removing student 2 leaves student 3’s typed answers intact. <code>index + 1</code> is the displayed number, which re-flows. Stable id for React, positional number for humans.',
        code: 'const [studentIds, setStudentIds] = useState([1])\n\nfunction addStudent() {\n  setStudentIds((ids) => [...ids, Math.max(...ids) + 1])\n}',
      },
      {
        lane: 'browser', file: 'components/StudentBlock.tsx', title: 'Field names are namespaced per student',
        passes: 'student-2-gender',
        detail: 'Radios are grouped by <code>name</code> — a plain HTML rule. Without the prefix, picking “Girl” for student 2 would unpick student 1.',
        code: 'const group = `student-${groupId}`\n\n<input type="radio" name={`${group}-gender`} value={option.id} defaultChecked={i === 0} />\n<SubjectPicker initial={initialSubjects} name={`${group}-subjects`} />',
      },
      {
        lane: 'browser', file: 'components/SubjectPicker/SubjectPicker.tsx', title: 'A React-stateful control bridges back with hidden inputs',
        passes: 'one hidden input per chip',
        detail: 'The picker keeps its chips in state, then renders one hidden input per chip, all sharing a name. <code>form.getAll(name)</code> picks them all up.',
        code: '{subjects.map((subject) => (\n  <span key={subject} className="spicker__tag">\n    <input type="hidden" name={name} value={subject} />\n    {subject}\n    …\n  </span>\n))}',
      },
      {
        lane: 'browser', file: 'PostTuition.tsx', title: 'Next validates every step in between',
        passes: 'the complaint, or null',
        detail: 'The stepper is clickable, so jumping from step 1 to step 4 must not skip a requirement. On the first failure it jumps back to <em>that</em> step with <em>its</em> message.',
        code: 'function goTo(next: number) {\n  if (next > step) {\n    for (let i = step; i < next; i += 1) {\n      const problem = problemWith(i)\n      if (problem) { setStep(i); setError(problem); return }\n    }\n  }\n  setError(null); setStep(next)\n  window.scrollTo({ top: 0, behavior: \'smooth\' })\n}',
      },
      {
        lane: 'browser', file: 'PostTuition.tsx', title: 'Steps are hidden, never unmounted',
        passes: 'hidden={step !== 0}',
        detail: 'Conditional rendering would remove step 1 from the DOM, and <code>FormData</code> would not see it on submit. Since the data lives in the DOM, the DOM has to stay.',
        code: '<fieldset className="gpost__group" hidden={step !== 0}>\n  <legend className="gpost__legend">Who needs the tutor</legend>\n  …\n</fieldset>',
      },
      {
        lane: 'browser', file: 'PostTuition.tsx', title: 'Submit re-checks everything, then reads the form',
        passes: 'new FormData(event.currentTarget)',
        detail: 'A guardian can reach step 4, go back and empty a field. <code>getAll</code> collects checkbox groups — the seven day checkboxes all share the name <code>days</code>.',
        code: "const body: ApiTuitionCreate = {\n  area: String(form.get('area') ?? '').trim(),\n  students: readStudents(form),\n  days: form.getAll('days').map(String) as ApiWeekday[],\n  budget: Number(String(form.get('budget') ?? '').replace(/[^0-9]/g, '')),\n  contact_phone: phoneDigits(String(form.get('contact_phone') ?? '')),\n  …\n}",
      },
      {
        lane: 'network', file: 'POST /tuitions', title: 'One request carries the whole post',
        passes: 'students as a nested array',
        detail: 'Phone is normalised on both sides — the client so it can check the length first, the server because it cannot trust that the client did.',
        lang: 'json',
        code: '{\n  "area": "Zindabazar",\n  "address": "House 4, Road 2 — near Blue Water Tower",\n  "students": [\n    { "class_label": "Class 9", "curriculum": "bangla", "medium": "Bangla",\n      "gender": "boy", "subjects": ["Physics", "Higher Math"] }\n  ],\n  "days": ["sat", "mon", "wed"],\n  "duration_hours": 1.5,\n  "time_of_day": "evening",\n  "budget": 5000,\n  "contact_phone": "01712345678",\n  "gender_pref": "any",\n  "note": null\n}',
      },
      {
        lane: 'browser', file: 'PostTuition.tsx', title: 'Straight to the new post’s bid list',
        passes: 'post.id from the response',
        detail: 'The response carries the new id, so the guardian lands on the (currently empty) bid page rather than back on a list where they would have to find it.',
        code: "const post = await api<ApiTuition>('/tuitions', { method: 'POST', body })\nnavigate(`/guardian/bids/${post.id}`, { replace: true })",
      },
    ],
  },

  ch11: {
    title: 'Accepting a bid — and why this one is not optimistic',
    steps: [
      {
        lane: 'browser', file: 'components/TutorBidCard.tsx', title: 'Three buttons, one handler',
        passes: "decide(bid.id, 'accept')",
        detail: 'The card is presentational. It calls what it was handed.',
        code: "<TutorBidCard\n  bid={bid}\n  busy={busy}\n  onAccept={() => decide(bid.id, 'accept')}\n  onShortlist={() => decide(bid.id, 'shortlist')}\n  onDecline={() => decide(bid.id, 'decline')}\n  onMessage={() => message(bid.tutorId)}\n/>",
      },
      {
        lane: 'browser', file: 'pages/TuitionBids/TuitionBids.tsx', title: 'The action is part of the URL',
        passes: "Decision = 'accept' | 'shortlist' | 'decline'",
        detail: 'A union type means the action interpolates straight into the path and a typo fails to compile. One page-level <code>busy</code> flag disables every button — accepting two tutors at once is not something to allow.',
        code: "async function decide(bidId: string, action: Decision) {\n  setError(null)\n  setBusy(true)\n  try {\n    await api(`/bids/${bidId}/${action}`, { method: 'POST' })",
      },
      {
        lane: 'network', file: 'POST /bids/118/accept', title: 'No body — the URL says everything',
        passes: 'Bearer token only',
        detail: 'The bid id and the verb are the whole request.',
      },
      {
        lane: 'server', file: 'backend/app/routers/bids.py', title: 'The server does far more than one update',
        passes: 'a cascade',
        detail: 'The bid becomes accepted, the post becomes filled, other bids may be auto-declined, notifications are written for each affected tutor, the phone number becomes visible to the winner, and a thread may open. Too much to model in the client.',
      },
      {
        lane: 'browser', file: 'TuitionBids.tsx', title: 'So: refetch, do not guess',
        passes: 'bids.reload(); post.reload()',
        detail: 'This is the rule. <code>mutate</code> when you can compute the result yourself with certainty — a bookmark, a withdrawn row. <code>reload</code> when the server does more than you can predict.',
        code: '    bids.reload()\n    post.reload()\n  } catch (err) {\n    setError(err instanceof ApiError ? err.message : \'Could not reach the server\')\n  } finally {\n    setBusy(false)\n  }',
      },
      {
        lane: 'browser', file: 'the screen', title: 'The post is now filled',
        passes: 'status: "filled"',
        detail: 'The accepted card shows a “Hired” pill and loses its action buttons. On the tutor’s side the post drops off the board entirely — which is exactly the gap <code>HiredBanner</code> exists to fill.',
      },
    ],
  },

  ch13: {
    title: 'Sending a message — optimistic, with a full rollback',
    steps: [
      {
        lane: 'browser', file: 'src/shared/pages/Messages/Messages.tsx', title: 'Guard before anything else',
        passes: 'draft.trim()',
        detail: 'No empty messages, no double sends. <code>sending</code> also disables the button.',
        code: "async function send(event: React.FormEvent) {\n  event.preventDefault()\n  const body = draft.trim()\n  if (!body || sending) return\n\n  setSending(true)\n  setError(null)",
      },
      {
        lane: 'browser', file: 'Messages.tsx — Conversation', title: 'Build a fake message with a negative id',
        passes: 'id: -Date.now()',
        detail: 'Real ids from the database are positive, so a negative one can never collide — and it is unique. That makes it a reliable handle for finding this exact bubble again, to replace it or to remove it.',
        code: "const pending: ApiMessage = {\n  id: -Date.now(),\n  conversation_id: threadId,\n  sender_id: meId,\n  body,\n  read_at: null,\n  created_at: new Date().toISOString(),\n}",
      },
      {
        lane: 'browser', file: 'Messages.tsx', title: 'Append it and clear the box',
        passes: 'mutate(current => [...current, pending])',
        detail: 'The bubble appears instantly and the composer empties. The thread does not sit still while a round trip happens.',
        code: 'messages.mutate((current) => [...(current ?? []), pending])\nsetDraft(\'\')',
      },
      {
        lane: 'network', file: 'POST /chat/threads/7/messages', title: 'Now the request goes out',
        passes: '{ body: "…" }',
        detail: 'The outer <code>body</code> is the option name; the inner one is the JSON field. Shorthand property syntax, not a typo.',
        code: "const saved = await api<ApiMessage>(`/chat/threads/${threadId}/messages`, {\n  method: 'POST',\n  body: { body },\n})",
      },
      {
        lane: 'browser', file: 'Messages.tsx — success', title: 'Swap the fake for the server’s row',
        passes: 'the real id and timestamp',
        detail: 'The bubble does not visibly change; it just becomes real, with read-tracking attached. Then the parent refreshes the thread list and the badges.',
        code: 'messages.mutate((current) =>\n  (current ?? []).map((m) => (m.id === pending.id ? saved : m)),\n)\nonSent()   // threads.reload(); bell.reload()',
      },
      {
        lane: 'browser', file: 'Messages.tsx — failure', title: 'Remove it, and hand the text back',
        passes: 'setDraft(body)',
        detail: 'A failed send on a flaky connection returns your text to the box, so it is a retry rather than a retype. That one line is the difference between a frustrating app and a forgiving one.',
        code: "} catch (err) {\n  messages.mutate((current) => (current ?? []).filter((m) => m.id !== pending.id))\n  // Handed back rather than lost, so a failed send is a retry and not a\n  // retype.\n  setDraft(body)\n  setError(err instanceof ApiError ? err.message : 'Could not send that message')\n}",
      },
      {
        lane: 'browser', file: 'Messages.tsx', title: 'An effect scrolls to the newest bubble',
        passes: 'rows.length',
        detail: 'An empty div at the bottom of the list is the scroll anchor. Depending on the <em>count</em> rather than the array means it fires on open, on poll and on send — not on every render.',
        code: "useEffect(() => {\n  endRef.current?.scrollIntoView({ block: 'end' })\n}, [rows.length])",
      },
      {
        lane: 'network', file: 'GET /chat/threads/7/messages', title: 'And a 12-second poll keeps it current',
        passes: 'only while the tab is visible',
        detail: 'The fastest poll in the app, because this is where someone is actively waiting for a reply. <code>usePoll</code> drops the timer on <code>visibilitychange</code> and fires once immediately on return.',
        code: 'const messages = useAsync(loadMessages)   // deliberately not cached\nusePoll(messages.reload, 12_000)',
      },
    ],
  },

  ch14: {
    title: 'A guardian accepts — how the news reaches four components',
    steps: [
      {
        lane: 'server', file: 'backend — bids router', title: 'A notification row is written',
        passes: "kind: 'bid_accepted', post_id: 42",
        detail: 'The API records <strong>what happened</strong>, not where to go. Routes are the client’s business, so a URL stored here would rot the moment a path changed.',
        lang: 'json',
        code: '{\n  "id": 981,\n  "kind": "bid_accepted",\n  "post_id": 42,\n  "thread_id": 7,\n  "title": "Your bid was accepted",\n  "meta": "Class 9 · Zindabazar",\n  "read_at": null\n}',
      },
      {
        lane: 'network', file: 'GET /notifications', title: 'Up to 45 seconds later, the poll fires',
        passes: 'only while the tab is in front',
        detail: 'Polling a hidden tab spends a phone’s battery and the API’s rate limit on a screen nobody is looking at. The timer drops on hide and fires once immediately on return.',
        code: 'const POLL_MS = 45_000\nusePoll(reload, POLL_MS, signedIn)',
      },
      {
        lane: 'browser', file: 'src/shared/chrome/NotificationsProvider.tsx', title: 'One fetch, shared by everyone',
        passes: 'context value',
        detail: 'Three places want this. As a plain hook it would be three fetches on three timers — three identical requests a minute to answer one question. That is the whole argument for a provider.',
        code: "const notes = useAsync(loadNotes, { enabled: signedIn, key: 'notifications' })\nconst chat = useAsync(loadUnread, { enabled: signedIn, key: 'chat:unread' })",
      },
      {
        lane: 'browser', file: 'NotificationsProvider.tsx', title: 'The count is derived, not fetched',
        passes: 'unread = 1',
        detail: 'Counting locally means the badge responds the instant a row is marked read, with no extra request. <code>useMemo</code> keeps the context value stable so consumers do not re-render for nothing.',
        code: 'const value = useMemo<Chrome>(\n  () => ({\n    notifications,\n    unread: notifications.filter((n) => !n.read_at).length,\n    unreadMessages: chat.data?.unread ?? 0,\n    markRead, markAllRead, reload, loading,\n  }),\n  [notifications, loading, chat.data, markRead, markAllRead, reload],\n)',
      },
      {
        lane: 'browser', file: 'TopBar.tsx + BottomNav.tsx', title: 'Badges appear in both bars',
        passes: 'unread, unreadMessages',
        detail: 'The number is <code>aria-hidden</code> because it is already in the parent’s <code>aria-label</code> — otherwise a screen reader announces it twice.',
        code: '<summary className="tbar__icon" aria-label={`Notifications, ${unread} unread`}>\n  <Bell className="tbar__bell" />\n  {unread > 0 && <span className="tbar__badge" aria-hidden="true">{unread}</span>}\n</summary>',
      },
      {
        lane: 'browser', file: 'src/shared/api/notifications.ts', title: 'The client decides where the row leads',
        passes: '/tutor/bids?tab=accepted#post-42',
        detail: 'One function, used by the bell and the Updates feed, so a row cannot mean one thing in the dropdown and another on the page. It always returns a destination — a row that announces something and then does nothing is worse than one that lands roughly right.',
        code: "const tab =\n  note.kind === 'bid_accepted'\n    ? 'accepted'\n    : note.kind === 'bid_declined'\n      ? 'rejected'\n      : 'pending'\nreturn note.post_id == null\n  ? `/tutor/bids?tab=${tab}`\n  : `/tutor/bids?tab=${tab}#post-${note.post_id}`",
      },
      {
        lane: 'browser', file: 'TopBar.tsx', title: 'Clicking marks it read and navigates',
        passes: 'both, in one click',
        detail: '<code>onClick</code> on a <code>&lt;Link&gt;</code> runs <em>in addition to</em> navigation. The dot clears optimistically; the POST is fired and not awaited, because the next poll corrects it if it failed.',
        code: "api(`/notifications/${id}/read`, { method: 'POST' }).catch(() => {})",
      },
      {
        lane: 'browser', file: 'pages/MyBids/MyBids.tsx', title: 'The URL opens the right tab and row',
        passes: "?tab=accepted  #post-42",
        detail: 'The tab lives in the query string, so the link can name it. The browser scrolls to <code>#post-42</code> natively, because <code>BidRow</code> sets that id on every row.',
        code: "const [params, setParams] = useSearchParams()\nconst fromUrl = params.get('tab')\nconst tab: Tab = isTab(fromUrl) ? fromUrl : chosen\n\n// and on the row:\n<li id={`post-${post.id}`} className={`bids__row bids__row--${bid.status}`}>",
      },
    ],
  },
}

/* ------------------------------------------------------------------ */

const shell = readFileSync(join(here, '_shell.html'), 'utf8')
const payload = JSON.stringify({ chapters, flows }).replace(/</g, '\\u003c')
const out = shell.replace('__TUTORIAL_PAYLOAD__', () => payload)

writeFileSync(join(here, 'index.html'), out, 'utf8')

const kb = (Buffer.byteLength(out, 'utf8') / 1024).toFixed(0)
console.log(`built tutorial/index.html — ${chapters.length} chapters, ${Object.keys(flows).length} flows, ${kb} KB`)
