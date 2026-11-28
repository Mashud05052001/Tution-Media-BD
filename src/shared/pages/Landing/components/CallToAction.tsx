import { Link } from 'react-router-dom'
import { Sparkle } from '@/shared/components/Icon/Icon'
import './CallToAction.css'

export default function CallToAction() {
  return (
    <section className="cta" id="get-started">
      <div className="container cta__inner">
        <span className="cta__icon" aria-hidden="true">
          <Sparkle />
        </span>

        <h2 className="cta__title">Ready to find the perfect tutor?</h2>

        <p className="cta__sub">
          Join 12,000+ tutors and 8,500+ guardian families already using TuitionBD — completely
          free to get started.
        </p>

        <div className="cta__actions">
          <Link className="btn btn--amber" to="/login">
            Get Started Free
          </Link>
          <Link className="btn btn--ghost" to="/login">
            Browse as Tutor
          </Link>
        </div>
      </div>
    </section>
  )
}
