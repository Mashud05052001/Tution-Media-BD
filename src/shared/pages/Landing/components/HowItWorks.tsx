import { Family, GraduationCap } from '@/shared/components/Icon/Icon'
import './HowItWorks.css'

type Track = {
  tone: 'amber' | 'blue'
  badge: string
  Icon: (props: { className?: string }) => React.ReactElement
  steps: { title: string; body: string }[]
  cta: string
  href: string
}

const TRACKS: Track[] = [
  {
    tone: 'amber',
    badge: 'For Guardians & Parents',
    Icon: Family,
    steps: [
      {
        title: 'Post Your Requirement',
        body: 'Enter location, class, curriculum, subjects, preferred schedule, and your budget. Done in 3 minutes.',
      },
      {
        title: 'Collect Competitive Bids',
        body: 'Verified tutors review your post and bid with their proposed salary and a personal message.',
      },
      {
        title: 'Accept & Start Teaching',
        body: 'Compare full profiles, ratings, and reviews. Accept — tutor contact info revealed immediately.',
      },
    ],
    cta: 'Post a Tuition Job',
    href: '#post-job',
  },
  {
    tone: 'blue',
    badge: 'For Tutors & Teachers',
    Icon: GraduationCap,
    steps: [
      {
        title: 'Browse the Live Feed',
        body: 'See all open tuition posts near you. Filter by area, salary, curriculum, subjects, and time of day.',
      },
      {
        title: 'Place a Smart Bid',
        body: 'Set your rate, write a compelling pitch, and submit. Guardians see your full profile alongside your bid.',
      },
      {
        title: 'Get Accepted & Earn',
        body: 'Notification the moment a guardian picks you. Start teaching and get paid directly — no commission.',
      },
    ],
    cta: 'Browse Open Tuitions',
    href: '#browse',
  },
]

export default function HowItWorks() {
  return (
    <section className="section how" id="how-it-works">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">How it works</p>
          <h2 className="section-title">Simple for everyone</h2>
        </div>

        <div className="how__grid">
          {TRACKS.map((track) => (
            <article key={track.badge} className={`track track--${track.tone}`}>
              <span className="track__badge">
                <track.Icon className="track__icon" />
                {track.badge}
              </span>

              <ol className="track__steps">
                {track.steps.map((step, i) => (
                  <li key={step.title} className="track__step">
                    <span className="track__num">{String(i + 1).padStart(2, '0')}</span>
                    <div>
                      <h3 className="track__step-title">{step.title}</h3>
                      <p className="track__step-body">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <a
                className={`btn btn--block ${track.tone === 'amber' ? 'btn--amber' : 'btn--blue'}`}
                href={track.href}
              >
                {track.cta} <span aria-hidden="true">→</span>
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
