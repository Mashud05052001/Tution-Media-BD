import {
  Clock,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkle,
  User,
} from '@/shared/components/Icon/Icon'
import './Features.css'

const FEATURES = [
  {
    Icon: ShieldCheck,
    title: 'Verified Tutors',
    body: 'Every tutor is identity-verified with institution and NID confirmation.',
  },
  {
    Icon: Clock,
    title: 'Real-time Bids',
    body: 'Post your requirement and start receiving competitive bids within minutes.',
  },
  {
    Icon: User,
    title: 'Full Profiles',
    body: 'See education, experience, ratings, and guardian reviews before you decide.',
  },
  {
    Icon: Lock,
    title: 'Contact Privacy',
    body: 'Phone numbers are revealed only after acceptance — no spam, ever.',
  },
  {
    Icon: Sparkle,
    title: 'Smart Matching',
    body: 'Our algorithm surfaces the most relevant tutors for your location and curriculum.',
  },
  {
    Icon: MessageCircle,
    title: '24/7 Support',
    body: 'Dedicated support team based in Sylhet ready to help you any time.',
  },
]

export default function Features() {
  return (
    <section className="section features" id="why">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">Why TuitionBD</p>
          <h2 className="section-title">Built for Bangladesh&rsquo;s tutors and families</h2>
          <p className="section-sub">
            Every feature is designed to make tutor finding faster, safer, and more transparent.
          </p>
        </div>

        <div className="features__grid">
          {FEATURES.map((feature) => (
            <article key={feature.title} className="feature">
              <span className="feature__icon" aria-hidden="true">
                <feature.Icon />
              </span>
              <h3 className="feature__title">{feature.title}</h3>
              <p className="feature__body">{feature.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
