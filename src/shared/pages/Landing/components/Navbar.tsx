import { Link } from 'react-router-dom'
import './Navbar.css'

export default function Navbar() {
  return (
    <header className="nav">
      <div className="container nav__inner">
        <Link className="nav__brand" to="/#top">
          <span className="nav__mark" aria-hidden="true" />
          <span className="nav__name">TuitionBD</span>
        </Link>

        <nav className="nav__actions">
          <Link className="nav__link" to="/login">
            Log In
          </Link>
          <Link className="btn btn--blue nav__cta" to="/login">
            Get Started
          </Link>
        </nav>
      </div>
    </header>
  )
}
