import { Link } from 'react-router-dom'
import './Footer.css'

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <a className="footer__brand" href="#top">
          <span className="footer__mark" aria-hidden="true" />
          TuitionBD
        </a>

        <nav className="footer__links">
          <a href="#how-it-works">How it works</a>
          <a href="#why">Why TuitionBD</a>
          <Link to="/login">Browse tuitions</Link>
          <Link to="/login">Support</Link>
        </nav>

        <p className="footer__note">© {new Date().getFullYear()} TuitionBD · Sylhet, Bangladesh</p>
      </div>
    </footer>
  )
}
