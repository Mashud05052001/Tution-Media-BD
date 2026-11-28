/**
 * Thin fetch wrapper.
 *
 * Holds the base URL, attaches the bearer token, and turns non-2xx responses
 * into a typed error the UI can render.
 */

/**
 * Vite inlines this at build time, so it has to be set wherever the bundle is
 * built — not where it runs. Falling back to localhost in a deployed build is
 * what makes a live site quietly call the visitor's own machine, so outside
 * development a missing value is an error rather than a default.
 */
const configured = import.meta.env.VITE_API_URL as string | undefined
const BASE = configured ?? (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '')

if (!BASE) {
  console.error(
    'VITE_API_URL is not set. This build cannot reach an API — set it in the ' +
      'hosting project and redeploy, since Vite bakes it in at build time.',
  )
}

const TOKEN_KEY = 'tuitionbd.token'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    // Private mode — the session simply does not persist.
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  /** Query params; undefined and empty arrays are dropped. */
  params?: Record<string, string | number | boolean | string[] | undefined>
  signal?: AbortSignal
}

function buildUrl(path: string, params?: Options['params']): string {
  const url = new URL(BASE + path)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === '' ) continue
      if (Array.isArray(value)) {
        // FastAPI reads repeated keys as a list.
        value.forEach((v) => url.searchParams.append(key, v))
      } else {
        url.searchParams.set(key, String(value))
      }
    }
  }
  return url.toString()
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const { method = 'GET', body, params, signal } = options
  const token = getToken()

  if (!BASE) {
    throw new ApiError(0, 'This site is not configured with an API address.')
  }

  let res: Response
  try {
    res = await fetch(buildUrl(path, params), {
      method,
      signal,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (err) {
    // An aborted request is the caller's doing, not a failure worth reporting.
    if (err instanceof DOMException && err.name === 'AbortError') throw err

    // fetch rejects identically for a server that is down, a request blocked
    // by something in front of it, and a CORS refusal — and a blocked response
    // cannot be read, so there is nothing in it to inspect. Asking a second,
    // simpler question separates the cases: if /health answers, the API is
    // reachable from this browser and it was *this* request that was stopped.
    let reachable = false
    try {
      const probe = await fetch(`${BASE}/health`, { method: 'GET' })
      reachable = probe.ok
    } catch {
      reachable = false
    }

    console.error(
      `[api] ${method} ${path} could not be sent.`,
      reachable
        ? 'The API answered /health, so it is up and this request was blocked ' +
            'on its way there — check the Network tab for a CORS message.'
        : 'The API did not answer /health either, so it is unreachable from here.',
      err,
    )

    if (!navigator.onLine) {
      throw new ApiError(0, 'You appear to be offline. Check your connection and try again.')
    }

    throw new ApiError(
      0,
      reachable
        ? 'The server is up, but this request was blocked before it arrived. ' +
            'Signing out and back in usually clears it.'
        : `Could not reach the API at ${BASE}.`,
    )
  }

  if (res.status === 204) return undefined as T

  const text = await res.text()
  const data = text ? JSON.parse(text) : null

  if (!res.ok) {
    // FastAPI puts the message in `detail`; validation errors make it a list.
    const detail = data?.detail
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? (detail[0]?.msg ?? 'Request failed')
          : `Request failed (${res.status})`
    throw new ApiError(res.status, message)
  }

  return data as T
}

/**
 * Wake the API and its database before anyone needs them.
 *
 * Both sleep when idle — the database after five quiet minutes — and the
 * first request after that pays for waking them. A visitor on the landing or
 * sign-in page has not asked for anything yet, but will within seconds, so
 * a throwaway request now moves that wait to where nobody is watching.
 * /health touches the database, which is the part that sleeps longest. A
 * plain GET with no headers, so it needs no CORS preflight; the answer is
 * ignored.
 */
export function warmApi(): void {
  if (!BASE) return
  void fetch(`${BASE}/health`, { mode: 'no-cors', cache: 'no-store' }).catch(() => undefined)
}
