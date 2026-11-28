import type { ReactNode } from 'react'
import { useEffect } from 'react'
import Navbar from '@/shared/pages/Landing/components/Navbar'
import Footer from '@/shared/pages/Landing/components/Footer'
import './InfoPage.css'

interface Props {
  /** Small label above the title — "Help", "Legal". */
  eyebrow: string
  title: string
  /** One line under the title. */
  lede?: string
  /** For the legal pages: when they last changed. */
  updated?: string
  children: ReactNode
}

/**
 * The frame for the public pages linked from the footer: Support, FAQ, Terms
 * and Privacy. Same top bar and footer as the landing page, so opening one of
 * these does not feel like leaving the site.
 */
export default function InfoPage({ eyebrow, title, lede, updated, children }: Props) {
  useEffect(() => {
    const previous = document.title
    document.title = `${title} — TuitionBD`
    return () => {
      document.title = previous
    }
  }, [title])

  return (
    <>
      <Navbar />
      <main className="info">
        <header className="info__hero">
          <div className="container info__heroInner">
            <p className="info__eyebrow">{eyebrow}</p>
            <h1 className="info__title">{title}</h1>
            {lede && <p className="info__lede">{lede}</p>}
            {updated && <p className="info__updated">Last updated {updated}</p>}
          </div>
        </header>
        <div className="container info__body">{children}</div>
      </main>
      <Footer />
    </>
  )
}
