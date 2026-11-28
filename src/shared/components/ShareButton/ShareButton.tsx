import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useToast } from '@/shared/chrome/useToast'
import { Copy, MessageCircle, Share } from '@/shared/components/Icon/Icon'
import './ShareButton.css'

interface Props {
  /** The page being shared — an absolute URL. */
  url: string
  /** A sentence or two describing it, sent ahead of the link. */
  text: string
  /** Title for the native share sheet; most apps ignore it. */
  title?: string
  /** Show the word "Share" next to the icon, not just the icon. */
  labelled?: boolean
  className?: string
}

/** A phone has a share sheet worth handing over to; a desktop's is a stub. */
function prefersNativeShare(): boolean {
  return (
    typeof navigator.share === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  )
}

const isTouch = () => window.matchMedia('(pointer: coarse)').matches

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    // Older browsers, or a page without clipboard permission.
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

/**
 * Send a post to someone else.
 *
 * On a phone it opens the system share sheet, which already lists WhatsApp,
 * Messenger and whatever else the person uses. Elsewhere it opens a small menu:
 * WhatsApp, Messenger (or Facebook on a desktop, where Messenger has no share
 * link without an app id), and copy link.
 *
 * The menu is portalled to the body with fixed positioning because the cards
 * it sits in clip their overflow, and a dropdown cut off at the card's edge is
 * worse than none.
 */
export default function ShareButton({ url, text, title, labelled, className = '' }: Props) {
  const toast = useToast()
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  const message = `${text}\n${url}`

  async function onClick(event: React.MouseEvent) {
    // Cards are links underneath; the button must not open the card too.
    event.preventDefault()
    event.stopPropagation()

    if (prefersNativeShare()) {
      try {
        await navigator.share({ title, text, url })
      } catch (err) {
        // Dismissing the sheet is an AbortError — nothing to say about it.
        if (!(err instanceof DOMException && err.name === 'AbortError')) setOpen(true)
      }
      return
    }
    setOpen((o) => !o)
  }

  // Place the menu under the button, kept inside the viewport.
  useLayoutEffect(() => {
    if (!open || !button.current) return
    const place = () => {
      const r = button.current!.getBoundingClientRect()
      const width = 220
      const height = menu.current?.offsetHeight ?? 180
      const left = Math.min(Math.max(8, r.right - width), window.innerWidth - width - 8)
      const below = r.bottom + 6
      const top = below + height > window.innerHeight - 8 ? Math.max(8, r.top - height - 6) : below
      setPos({ top, left })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])

  // Close on outside press or Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (menu.current?.contains(t) || button.current?.contains(t)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Focus the first item once the menu is placed — not on every reposition,
  // or scrolling the page would keep yanking focus back to it.
  const placed = pos !== null
  useEffect(() => {
    if (open && placed) menu.current?.querySelector<HTMLElement>('a, button')?.focus()
  }, [open, placed])

  async function copy() {
    const ok = await copyText(url)
    toast(ok ? 'Link copied' : 'Could not copy the link', ok ? 'ok' : 'bad')
    setOpen(false)
  }

  const encodedUrl = encodeURIComponent(url)
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(message)}`
  const messenger = isTouch()
    ? `fb-messenger://share/?link=${encodedUrl}`
    : `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`share${labelled ? ' share--labelled' : ''} ${className}`.trim()}
        aria-label={labelled ? undefined : 'Share this tuition'}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onClick}
      >
        <Share />
        {labelled && <span>Share</span>}
      </button>

      {open &&
        createPortal(
          <div
            ref={menu}
            className="share__menu"
            role="menu"
            style={pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden' }}
          >
            <a
              role="menuitem"
              className="share__item"
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              <span className="share__icon share__icon--wa" aria-hidden="true">
                <MessageCircle />
              </span>
              WhatsApp
            </a>
            <a
              role="menuitem"
              className="share__item"
              href={messenger}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              <span className="share__icon share__icon--fb" aria-hidden="true">
                <MessageCircle />
              </span>
              {isTouch() ? 'Messenger' : 'Facebook'}
            </a>
            <button role="menuitem" type="button" className="share__item" onClick={copy}>
              <span className="share__icon" aria-hidden="true">
                <Copy />
              </span>
              Copy link
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}
