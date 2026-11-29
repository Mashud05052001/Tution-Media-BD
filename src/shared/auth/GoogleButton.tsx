import { useCallback, useEffect, useRef, useState } from 'react'
import { useTheme } from '@/shared/theme/theme'
import './GoogleButton.css'

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client'
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

// Google renders into an iframe of a fixed pixel width and accepts only this
// range, so the container's width is clamped into it rather than passed raw.
const MIN_WIDTH = 200
const MAX_WIDTH = 400

interface CredentialResponse {
  credential?: string
}

interface Props {
  /** Receives the ID token Google signs. The backend verifies it. */
  onCredential: (credential: string) => void
  /** Google renders the wording itself, from its own translations. */
  text?: 'signin_with' | 'signup_with' | 'continue_with'
  disabled?: boolean
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (response: CredentialResponse) => void
            ux_mode?: 'popup' | 'redirect'
          }) => void
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void
        }
      }
    }
  }
}

/** Loads Google's script once, however many buttons ask for it. */
let loading: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Could not load Google sign-in'))
    document.head.appendChild(script)
  })
  return loading
}

/**
 * Google's own rendered button. It hands back an ID token, which is the only
 * thing we forward — the backend decides who that token belongs to and
 * whether they are allowed in, so nothing here is worth tampering with.
 */
export default function GoogleButton({ onCredential, text = 'continue_with', disabled }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  // Google calls back from outside React, so the latest handler lives in a ref
  // rather than re-initialising the library on every render.
  const handler = useRef(onCredential)
  handler.current = onCredential
  // Google draws the button in its own iframe, so dark mode has to ask for
  // its dark variant — and redraw when the theme changes.
  const { theme } = useTheme()

  const draw = useCallback(() => {
    const parent = host.current
    if (!parent || !window.google) return

    // The card is 400px at most and narrower than that on a phone; a button
    // wider than its container would spill out of the card.
    const available = parent.clientWidth || MIN_WIDTH
    const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, available)))

    // renderButton appends, so a redraw would stack a second button.
    parent.replaceChildren()
    window.google.accounts.id.renderButton(parent, {
      type: 'standard',
      theme: theme === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      text,
      shape: 'rectangular',
      logo_alignment: 'center',
      width,
    })
  }, [text, theme])

  useEffect(() => {
    if (!CLIENT_ID || !host.current) return
    let cancelled = false

    loadScript()
      .then(() => {
        if (cancelled || !host.current || !window.google) return
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => {
            if (response.credential) handler.current(response.credential)
          },
        })
        draw()
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [draw])

  // Rotating a phone changes the card's width, and the iframe does not reflow
  // on its own — it has to be drawn again at the new size.
  useEffect(() => {
    const parent = host.current
    if (!CLIENT_ID || !parent || typeof ResizeObserver === 'undefined') return

    let last = parent.clientWidth
    const observer = new ResizeObserver(() => {
      const next = parent.clientWidth
      // Ignore sub-pixel churn; only a real size change is worth a redraw.
      if (Math.abs(next - last) < 8) return
      last = next
      draw()
    })
    observer.observe(parent)
    return () => observer.disconnect()
  }, [draw])

  if (!CLIENT_ID) {
    // Google is the only way in, so a missing client id leaves the card with
    // nothing on it. Say so on screen rather than only in the console — and
    // note that this branch is what survives minification when the variable
    // is unset, since everything above becomes unreachable.
    console.error(
      'VITE_GOOGLE_CLIENT_ID is not set. Sign-in cannot work: set it where the ' +
        'bundle is built and redeploy, since Vite inlines it at build time.',
    )
    return <p className="gbtn__failed">Sign-in is not configured on this deployment.</p>
  }

  if (failed) {
    return <p className="gbtn__failed">Google sign-in could not load. Check your connection.</p>
  }

  return (
    <>
      <div className={`gbtn${disabled ? ' is-disabled' : ''}`} ref={host} />
      {/* Development only — never shipped. The commonest local failure is an
          origin missing from the OAuth client, which Google reports only in
          the console while the button sits there blank or erroring. */}
      {import.meta.env.DEV && (
        <p className="gbtn__failed">
          Dev: if the Google button is blank or says "not allowed", add{' '}
          <code>{window.location.origin}</code> to Authorized JavaScript origins for this client ID
          in Google Cloud Console.
        </p>
      )}
    </>
  )
}
