import { Link } from 'react-router-dom'
import { SITE, supportMailto, whatsappDisplay, whatsappLink } from '@/shared/data/site'
import './Footer.css'

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <Link className="footer__brand" to="/#top">
          <span className="footer__mark" aria-hidden="true" />
          TuitionBD
        </Link>

        <nav className="footer__links" aria-label="Footer">
          <Link to="/#how-it-works">How it works</Link>
          <Link to="/#why">Why TuitionBD</Link>
          {/* Signed out, the tutor area sends them to log in — as a tutor —
              and brings them straight back to the board afterwards. */}
          <Link to="/tutor/tuitions">Browse tuitions</Link>
          <Link to="/faq">FAQ</Link>
          <Link to="/support">Support</Link>
        </nav>
      </div>

      <div className="container footer__bottom">
        <p className="footer__note">
          © {new Date().getFullYear()} TuitionBD · {SITE.city}
        </p>
        <nav className="footer__legal" aria-label="Legal and contact">
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
          <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">
            WhatsApp {whatsappDisplay}
          </a>
          <a href={supportMailto()}>{SITE.supportEmail}</a>
        </nav>
      </div>
    </footer>
  )
}
