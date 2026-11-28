/**
 * Small data-fetching hooks.
 *
 * Deliberately not a query library — the app has a handful of screens. What it
 * does borrow from one is the behaviour that matters on a slow connection:
 *
 * - a superseded request is aborted, so a fast filter change does not leave
 *   several board fetches racing and the loser overwriting the winner;
 * - previous data stays on screen while the next fetch runs, so changing a
 *   filter does not blank the page and reflow it twice;
 * - a page you have already seen comes back instantly and refreshes behind
 *   you, instead of showing a spinner for data that has not changed.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import { ApiError } from '@/shared/api/client'

/**
 * What each cache key last resolved to.
 *
 * Module scope, so it survives unmounting a page. It is a render cache and
 * nothing more: every entry is revalidated the moment it is read, so a stale
 * value is on screen only for the length of one request.
 */
const cache = new Map<string, unknown>()

/**
 * The same cache, kept on the device between visits.
 *
 * Every request to the API costs whole seconds when it has to wake up, and
 * the first screen of a visit used to wait on all of it — a reload started
 * empty, so the app opened on skeletons every time. Now a screen opened
 * before paints what it showed last time, at once, and the fetch that
 * follows replaces it a moment later. Same rule as in memory: always
 * revalidated, never trusted.
 *
 * Entries belong to one account. They are stamped with its id and read back
 * only for that id, and sign-out wipes them, so a shared phone never shows
 * one person's board to the next. They expire after a week, and only the
 * most recent MAX_STORED survive. Anything without a key — the open chat
 * thread — is never stored.
 */
const STORE_PREFIX = 'tuitionbd.cache:'
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const MAX_STORED = 30

interface Stored {
  u: number
  t: number
  v: unknown
}

let owner: number | null = null

/** Whose cache this is. Set by AuthProvider as soon as it knows. */
export function setCacheOwner(id: number | null) {
  if (owner !== null && id !== null && id !== owner) clearAsyncCache()
  owner = id
}

function storedKeys(): string[] {
  const keys: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i)
      if (k?.startsWith(STORE_PREFIX)) keys.push(k)
    }
  } catch {
    /* storage unavailable — nothing stored */
  }
  return keys
}

function readStored(key: string): { hit: boolean; value: unknown } {
  if (owner === null) return { hit: false, value: undefined }
  try {
    const raw = localStorage.getItem(STORE_PREFIX + key)
    if (!raw) return { hit: false, value: undefined }
    const entry = JSON.parse(raw) as Stored
    if (entry.u !== owner || Date.now() - entry.t > MAX_AGE_MS) {
      localStorage.removeItem(STORE_PREFIX + key)
      return { hit: false, value: undefined }
    }
    return { hit: true, value: entry.v }
  } catch {
    return { hit: false, value: undefined }
  }
}

function writeStored(key: string, value: unknown) {
  if (owner === null) return
  const entry: Stored = { u: owner, t: Date.now(), v: value }
  try {
    localStorage.setItem(STORE_PREFIX + key, JSON.stringify(entry))
  } catch {
    // Full: drop everything of ours rather than fail every write from here on.
    for (const k of storedKeys()) localStorage.removeItem(k)
    return
  }
  const keys = storedKeys()
  if (keys.length <= MAX_STORED) return
  const byAge = keys
    .map((k) => {
      try {
        return { k, t: (JSON.parse(localStorage.getItem(k) ?? '{}') as Stored).t ?? 0 }
      } catch {
        return { k, t: 0 }
      }
    })
    .sort((a, b) => a.t - b.t)
  for (const { k } of byAge.slice(0, keys.length - MAX_STORED)) localStorage.removeItem(k)
}

/** The cached value for `key`, from memory or, failing that, the device. */
function cached<T>(key: string | undefined): T | null {
  if (key === undefined) return null
  if (cache.has(key)) return cache.get(key) as T
  const stored = readStored(key)
  if (!stored.hit) return null
  cache.set(key, stored.value)
  return stored.value as T
}

function remember(key: string | undefined, value: unknown) {
  if (key === undefined) return
  cache.set(key, value)
  writeStored(key, value)
}

/** Forget cached pages, here and on the device. Called on sign-out. */
export function clearAsyncCache() {
  cache.clear()
  try {
    for (const k of storedKeys()) localStorage.removeItem(k)
  } catch {
    /* nothing to clear */
  }
}

export interface Async<T> {
  data: T | null
  /** True only for the first load, when there is nothing to show yet. */
  loading: boolean
  /** True while any fetch is in flight, including a refresh over stale data. */
  refreshing: boolean
  error: string | null
  reload: () => void
  /**
   * Replace the value without a round trip — for when a mutation's outcome is
   * already known and refetching would only cost a wait. Writes through to the
   * cache, so navigating away and back does not resurrect the old value.
   */
  mutate: (next: T | ((current: T | null) => T)) => void
}

export interface AsyncOptions {
  enabled?: boolean
  /**
   * Opt in to the cross-navigation cache under this key. Include anything the
   * fetcher varies on — a filtered board is not the same page as an unfiltered
   * one. Omit it for anything that must be read fresh.
   */
  key?: string
}

/**
 * `fetcher` receives an AbortSignal and must be stable — wrap it in useCallback
 * at the call site, or the effect re-runs on every render.
 *
 * The second argument accepts a bare boolean for the common "is this ready to
 * run" case, so existing call sites read unchanged.
 */
export function useAsync<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  options: boolean | AsyncOptions = true,
): Async<T> {
  const { enabled = true, key } = typeof options === 'boolean' ? { enabled: options } : options

  // Seeded from the cache during the first render, not in an effect, so a
  // revisited page paints with its content already there rather than painting
  // empty and then filling in.
  const [data, setData] = useState<T | null>(() => cached<T>(key))
  const [refreshing, setRefreshing] = useState(enabled)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  // Which fetch is the current one. A response from an earlier call is ignored
  // even if it arrives last, which is what makes rapid filter changes safe.
  const latest = useRef(0)

  // Reading a different key means a different page: show what is cached for it
  // immediately rather than leaving the previous key's data up.
  const lastKey = useRef(key)
  if (lastKey.current !== key) {
    lastKey.current = key
    setData(cached<T>(key))
  }

  useEffect(() => {
    if (!enabled) {
      setRefreshing(false)
      return
    }

    const id = ++latest.current
    const controller = new AbortController()
    setRefreshing(true)
    setError(null)

    fetcher(controller.signal)
      .then((value) => {
        remember(key, value)
        if (latest.current === id) {
          setData(value)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        // An abort is this hook's own doing, never something to show.
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (latest.current !== id) return
        setError(err instanceof ApiError ? err.message : 'Could not reach the server')
      })
      .finally(() => {
        if (latest.current === id) setRefreshing(false)
      })

    return () => controller.abort()
  }, [fetcher, enabled, nonce, key])

  const reload = useCallback(() => setNonce((n) => n + 1), [])

  const mutate = useCallback(
    (next: T | ((current: T | null) => T)) => {
      setData((current) => {
        const value = typeof next === 'function' ? (next as (c: T | null) => T)(current) : next
        remember(key, value)
        return value
      })
    },
    [key],
  )

  return { data, loading: refreshing && data === null, refreshing, error, reload, mutate }
}

/**
 * Returns `value` only once it has stopped changing for `delay` ms.
 *
 * The search box needs this: it is wired to the board fetch, so without it
 * typing "physics" fires seven requests and only the last one's result is
 * wanted. Filters that change by click are not debounced — one click is one
 * intent — so only the text input passes through here.
 */
export function useDebounced<T>(value: T, delay = 300): T {
  const [settled, setSettled] = useState(value)

  useEffect(() => {
    if (value === settled) return
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay, settled])

  return settled
}

/**
 * Re-run something on a timer, but only while the tab is actually in front of
 * the reader.
 *
 * The bell and the thread list both need to notice things that happened
 * elsewhere, and this app has no socket. Polling a hidden tab would spend a
 * phone's battery and the API's rate limit on a screen nobody is looking at,
 * so the timer is dropped on hide and fires once immediately on return —
 * which is the moment the answer is most likely to have changed.
 */
export function usePoll(reload: () => void, ms: number, enabled = true) {
  // Held in a ref so a caller passing an inline closure does not restart the
  // interval on every render.
  const saved = useRef(reload)
  saved.current = reload

  useEffect(() => {
    if (!enabled || ms <= 0) return

    let timer: ReturnType<typeof setInterval> | undefined

    const start = () => {
      if (timer === undefined) timer = setInterval(() => saved.current(), ms)
    }
    const stop = () => {
      if (timer !== undefined) {
        clearInterval(timer)
        timer = undefined
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        saved.current()
        start()
      } else {
        stop()
      }
    }

    if (document.visibilityState === 'visible') start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [ms, enabled])
}
