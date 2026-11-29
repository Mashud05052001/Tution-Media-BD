/**
 * Light / dark theme.
 *
 * The reader's choice is 'light', 'dark' or — until they make one — 'system',
 * which follows the OS setting and keeps following it if it changes (phones
 * that switch at sunset). The resolved value is written to
 * <html data-theme="…">, and index.css swaps its colour tokens on that.
 *
 * index.html runs the same resolution inline before the first paint, so a
 * dark-mode visitor never sees a white flash while the bundle loads. Keep
 * STORAGE_KEY and the colours below in step with that script.
 */

import { useSyncExternalStore } from 'react'

export type ThemePref = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'tuitionbd.theme'

/** The browser/status-bar colour on phones, per theme. */
const CHROME_COLOUR: Record<Theme, string> = { light: '#0a1746', dark: '#0b1120' }

const media = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

let pref: ThemePref = readPref()

function resolve(p: ThemePref): Theme {
  if (p === 'system') return media.matches ? 'dark' : 'light'
  return p
}

function apply() {
  const theme = resolve(pref)
  document.documentElement.dataset.theme = theme
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((m) => (m.content = CHROME_COLOUR[theme]))
  listeners.forEach((l) => l())
}

// The OS switched (or the user changed it in system settings): follow it,
// unless they picked a theme here.
media.addEventListener('change', () => {
  if (pref === 'system') apply()
})

// Another tab changed the setting.
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) {
    pref = readPref()
    apply()
  }
})

export function setThemePref(next: ThemePref) {
  pref = next
  try {
    if (next === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, next)
  } catch {
    /* private mode — the choice lasts for this visit only */
  }
  apply()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The theme currently showing, and a toggle that flips it. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => resolve(pref))
  return {
    theme,
    toggle: () => setThemePref(theme === 'dark' ? 'light' : 'dark'),
  }
}

apply()
