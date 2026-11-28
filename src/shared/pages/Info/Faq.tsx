import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown } from '@/shared/components/Icon/Icon'
import InfoPage from './InfoPage'

interface Qa {
  q: string
  a: ReactNode
}

/**
 * Answers to what people ask before and after signing up. Every answer
 * describes how the app actually behaves today — if a rule changes in the
 * code, it changes here too.
 */
const GROUPS: { title: string; items: Qa[] }[] = [
  {
    title: 'Getting started',
    items: [
      {
        q: 'What is TuitionBD?',
        a: 'A marketplace that connects guardians who need a home tutor with tutors looking for tuitions. Guardians post what they need, tutors send offers (bids), and the guardian chooses who to hire.',
      },
      {
        q: 'How do I sign up?',
        a: 'Tap Get Started, choose whether you are a guardian or a tutor, and continue with your Google account. There is no separate password to remember.',
      },
      {
        q: 'Can I change between guardian and tutor later?',
        a: (
          <>
            Your role is set when the account is created. If you picked the wrong one,{' '}
            <Link to="/support">contact support</Link> and we will help.
          </>
        ),
      },
      {
        q: 'Does it cost anything?',
        a: 'Creating an account, posting a tuition and placing your first bid on a post are free. The only charge in the app today is the fee for bidding again on a post after the guardian has declined your bid. The amount is always shown on the button before you pay.',
      },
    ],
  },
  {
    title: 'For guardians',
    items: [
      {
        q: 'How do I post a tuition?',
        a: 'Go to Post tuition and add each student’s class, curriculum and subjects, then the days, time, duration, area, address and your monthly budget. Tutors in the area can see it as soon as you publish.',
      },
      {
        q: 'How do I choose between bids?',
        a: 'Open the post from My tuitions to see every bid with the tutor’s offer, message, institution, experience and rating. You can shortlist the ones you like, decline the rest, and message any tutor who has bid before deciding.',
      },
      {
        q: 'When does the tutor get my phone number?',
        a: 'Only after you accept their bid. Until then your number stays private and you talk through messages in the app.',
      },
      {
        q: 'Can I rate a tutor?',
        a: 'Yes. Once you have hired a tutor, you can give them 1 to 5 stars and an optional comment from the Hired tab. You can change your rating later.',
      },
    ],
  },
  {
    title: 'For tutors',
    items: [
      {
        q: 'How do I find tuitions?',
        a: 'Find tuitions lists open posts. Search by subject or class, filter by area, curriculum and time of day, and sort the list. Posts that match the subjects in your teaching profile are marked so you can spot them quickly.',
      },
      {
        q: 'How does bidding work?',
        a: 'Open a post, enter the monthly rate you want and a short message to the guardian, and submit. While the guardian has not decided, you can change your bid for free or withdraw it.',
      },
      {
        q: 'My bid was declined. Can I try again?',
        a: 'Yes, as long as the post is still open. Bidding again after a decline has a small fee, which is shown on the button before you confirm.',
      },
      {
        q: 'When do I get the guardian’s phone number?',
        a: 'When the guardian accepts your bid. Their number then appears on the tuition under My bids → Accepted.',
      },
      {
        q: 'Where can I see my reviews?',
        a: 'Open your profile menu and choose My reviews to see every rating and comment guardians have left you.',
      },
    ],
  },
  {
    title: 'Safety and account',
    items: [
      {
        q: 'How do I keep myself safe?',
        a: 'Keep conversations in the app until a bid is accepted, meet in the student’s home as agreed in the post, and never pay anyone to “confirm” a tuition. Report anything suspicious to support.',
      },
      {
        q: 'How do I share a tuition with a friend?',
        a: 'Tap the share icon on any tuition to send it on WhatsApp or Messenger, or copy the link.',
      },
      {
        q: 'How do I delete my account?',
        a: (
          <>
            Message us from the <Link to="/support">Support</Link> page using the Google email on
            your account, and we will delete it and the data linked to it.
          </>
        ),
      },
    ],
  },
]

export default function Faq() {
  return (
    <InfoPage
      eyebrow="Help"
      title="Frequently asked questions"
      lede="How posting, bidding, hiring and payments work on TuitionBD."
    >
      {GROUPS.map((group) => (
        <section key={group.title} className="faq__group">
          <h2 className="faq__groupTitle">{group.title}</h2>
          {group.items.map((item) => (
            <details key={item.q} className="faq__item">
              <summary className="faq__q">
                {item.q}
                <ChevronDown />
              </summary>
              <div className="faq__a">{item.a}</div>
            </details>
          ))}
        </section>
      ))}

      <div className="faq__cta">
        <h2>Still have a question?</h2>
        <p>We are happy to help on WhatsApp or by email.</p>
        <Link className="btn btn--amber" to="/support">
          Contact support
        </Link>
      </div>
    </InfoPage>
  )
}
