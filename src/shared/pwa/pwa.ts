/**
 * Installable app: registers the service worker and holds on to the
 * browser's install prompt so a button can offer it later.
 *
 * Chrome/Edge/Samsung Internet fire `beforeinstallprompt` once, early —
 * often before React has mounted anything — so it is captured here at import
 * time rather than in a component. iOS Safari never fires it; there the app
 * is installed from Share → "Add to Home Screen", which the manifest and
 * apple-touch-icon in index.html make work.
 */

import { useSyncExternalStore } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

window.addEventListener('beforeinstallprompt', (e) => {
  // Keep the browser's mini-infobar from appearing on its own; the app
  // offers installation from its own button instead.
  e.preventDefault()
  deferred = e as BeforeInstallPromptEvent
  notify()
})

window.addEventListener('appinstalled', () => {
  deferred = null
  notify()
})

/** Registered in production only: a worker caching Vite's dev server's
 *  unhashed modules would serve stale code during development. */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('Service worker registration failed', err)
    })
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether the browser will let us show an install prompt right now. */
export function useInstallPrompt() {
  const canInstall = useSyncExternalStore(subscribe, () => deferred !== null)
  return {
    canInstall,
    async install() {
      if (!deferred) return
      const event = deferred
      deferred = null
      notify()
      await event.prompt()
      await event.userChoice.catch(() => undefined)
    },
  }
}
