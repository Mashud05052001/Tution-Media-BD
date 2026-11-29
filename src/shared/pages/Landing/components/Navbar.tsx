import { Link } from 'react-router-dom'
import { Download } from '@/shared/components/Icon/Icon'
import { useInstallPrompt } from '@/shared/pwa/pwa'
import ThemeToggle from '@/shared/theme/ThemeToggle'
import './Navbar.css'

export default function Navbar() {
  const { canInstall, install } = useInstallPrompt()

  return (
    <header className="nav">
      <div className="container nav__inner">
        <Link className="nav__brand" to="/#top">
          <span className="nav__mark" aria-hidden="true" />
          <span className="nav__name">TuitionBD</span>
        </Link>

        <nav className="nav__actions">
          {canInstall && (
            <button
              type="button"
              className="nav__icon"
              onClick={() => void install()}
              aria-label="Install the TuitionBD app"
              title="Install app"
            >
              <Download />
            </button>
          )}
          <ThemeToggle className="nav__icon" />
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
