import { Link } from 'react-router-dom'
import { ArrowRight, FileText, MessageCircle, Send, ShieldCheck } from '@/shared/components/Icon/Icon'
import { SITE, supportMailto, whatsappDisplay, whatsappLink } from '@/shared/data/site'
import InfoPage from './InfoPage'

/** How to reach a person, and what to include so one message is enough. */
export default function Support() {
  return (
    <InfoPage
      eyebrow="Help"
      title="Support"
      lede="Stuck on a post, a bid or your account? Message us and a person will reply, usually within a day."
    >
      <div className="contact">
        <a className="contact__card" href={whatsappLink()} target="_blank" rel="noopener noreferrer">
          <span className="contact__icon contact__icon--wa" aria-hidden="true">
            <MessageCircle />
          </span>
          <span className="contact__label">WhatsApp</span>
          <span className="contact__value">{whatsappDisplay}</span>
          <span className="contact__note">The fastest way to reach us.</span>
        </a>

        <a className="contact__card" href={supportMailto()}>
          <span className="contact__icon" aria-hidden="true">
            <Send />
          </span>
          <span className="contact__label">Email</span>
          <span className="contact__value">{SITE.supportEmail}</span>
          <span className="contact__note">Best for longer questions or screenshots.</span>
        </a>
      </div>

      <section className="support__section">
        <h2 className="support__heading">Help us help you faster</h2>
        <ul className="support__tips">
          <li>Say whether you use TuitionBD as a <strong>guardian</strong> or a <strong>tutor</strong>.</li>
          <li>Include the Google email you sign in with.</li>
          <li>
            For a problem with a post or a bid, include the <strong>tuition code</strong> shown at
            the top of the post.
          </li>
          <li>A screenshot of any error message helps a lot.</li>
        </ul>
      </section>

      <section className="support__section">
        <h2 className="support__heading">Reporting a safety problem</h2>
        <p className="support__tips" style={{ paddingLeft: 0 }}>
          If someone asks you for money outside the app, behaves inappropriately, or you think a
          post or profile is fake, tell us on WhatsApp or by email straight away. Include their
          name and the tuition code. If you are in immediate danger, call 999.
        </p>
      </section>

      <section className="support__section">
        <h2 className="support__heading">Answers you might be looking for</h2>
        <div className="support__more">
          <Link to="/faq">
            Frequently asked questions <ArrowRight />
          </Link>
          <Link to="/terms">
            <FileText /> Terms of use
          </Link>
          <Link to="/privacy">
            <ShieldCheck /> Privacy policy
          </Link>
        </div>
      </section>
    </InfoPage>
  )
}
