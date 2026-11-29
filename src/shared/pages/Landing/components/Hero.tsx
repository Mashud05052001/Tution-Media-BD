import { Link } from 'react-router-dom'
import './Hero.css'

const PROOF_AVATARS = [
  { initials: 'SR', tint: 'linear-gradient(135deg, #f59e0b, #ef4444)' },
  { initials: 'MK', tint: 'linear-gradient(135deg, #3b82f6, #6366f1)' },
  { initials: 'NA', tint: 'linear-gradient(135deg, #10b981, #0ea5e9)' },
  { initials: 'TH', tint: 'linear-gradient(135deg, #8b5cf6, #ec4899)' },
]

const JOB_FACTS = [
  { label: 'Budget', value: '৳5,000/mo' },
  { label: 'Bids received', value: '6' },
  { label: 'Lowest bid', value: '৳4,500' },
  { label: 'Subjects', value: 'Physics, Math' },
]

export default function Hero() {
  return (
    <section className="hero" id="top">
      <div className="hero__bg" aria-hidden="true" />

      <div className="container hero__inner">
        <div className="hero__copy">
          <span className="hero__badge">
            <i className="hero__badge-dot" aria-hidden="true" />
            #1 Tutor Marketplace in Bangladesh
          </span>

          <h1 className="hero__title">
            Find Your
            <br />
            Perfect Tutor
            <br />
            <span className="hero__title-accent">in Hours.</span>
          </h1>

          <p className="hero__lede">
            Post your tuition requirement, collect competitive bids from verified tutors across
            Sylhet, and accept the best match — all in real time.
          </p>

          <div className="hero__ctas">
            <Link className="btn btn--amber" to="/login">
              Post a Tuition Job <span aria-hidden="true">→</span>
            </Link>
            <Link className="btn btn--ghost" to="/login">
              Browse as Tutor
            </Link>
          </div>

          <div className="hero__proof">
            <div className="hero__avatars">
              {PROOF_AVATARS.map((a) => (
                <span key={a.initials} className="hero__avatar" style={{ background: a.tint }}>
                  {a.initials}
                </span>
              ))}
            </div>
            <div className="hero__proof-text">
              <p>
                <strong>12,000+</strong> verified tutors
              </p>
              <p className="hero__rating">
                <span className="hero__stars" aria-hidden="true">
                  ★★★★★
                </span>
                <span>· 4.8 avg rating</span>
              </p>
            </div>
          </div>
        </div>

        <div className="hero__visual" aria-hidden="true">
          <article className="bid-card float float--a">
            <header className="bid-card__head">
              <span className="bid-card__kicker">New bid received</span>
              <span className="bid-card__time">Just now</span>
            </header>

            <div className="bid-card__body">
              <span className="bid-card__avatar">AH</span>
              <div className="bid-card__who">
                <p className="bid-card__name">Arif Hossain</p>
                <p className="bid-card__meta">BUET EEE · 3 yrs · ★ 4.9 (22 reviews)</p>
              </div>
              <div className="bid-card__price">
                <span className="bid-card__amount">৳4,800</span>
                <span className="bid-card__per">/month</span>
              </div>
            </div>

            <blockquote className="bid-card__quote">
              “Scored GPA 5 in SSC &amp; HSC. Helped 14 students achieve A+ in Physics in the last 2
              years.”
            </blockquote>

            <footer className="bid-card__actions">
              <span className="bid-card__btn bid-card__btn--primary">View Profile</span>
              <span className="bid-card__btn">Accept ✓</span>
            </footer>
          </article>

          <article className="job-card float float--b">
            <p className="job-card__kicker">Class 10 · Dhanmondi</p>
            <dl className="job-card__list">
              {JOB_FACTS.map((row) => (
                <div key={row.label} className="job-card__row">
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </article>

          <article className="toast float float--c">
            <span className="toast__icon">🎉</span>
            <div>
              <p className="toast__title">Tutor Accepted!</p>
              <p className="toast__sub">Arif Hossain is confirmed · Contact revealed</p>
            </div>
          </article>
        </div>
      </div>

      <svg className="hero__wave" viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0,74 C 300,116 660,112 980,62 C 1180,31 1330,14 1440,6 L1440,110 L0,110 Z"
          style={{ fill: 'var(--page)' }}
        />
      </svg>
    </section>
  )
}
