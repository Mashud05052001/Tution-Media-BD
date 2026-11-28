import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { SITE, supportMailto } from '@/shared/data/site'
import InfoPage from './InfoPage'

interface Section {
  id: string
  title: string
  body: ReactNode
}

function Doc({ sections }: { sections: Section[] }) {
  return (
    <div className="prose">
      <nav className="prose__toc" aria-label="Contents">
        <p>Contents</p>
        <ol>
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.title}</a>
            </li>
          ))}
        </ol>
      </nav>
      {sections.map((s) => (
        <section key={s.id}>
          <h2 id={s.id}>{s.title}</h2>
          {s.body}
        </section>
      ))}
    </div>
  )
}

const email = (
  <a href={supportMailto('Question about the terms or privacy policy')}>{SITE.supportEmail}</a>
)

/* ------------------------------------------------------------------ */

const TERMS: Section[] = [
  {
    id: 'about',
    title: 'About these terms',
    body: (
      <p>
        These terms apply to everyone who uses {SITE.name}, the website and app that connects
        guardians looking for a home tutor with tutors looking for tuitions. By creating an account
        or using the service you agree to them. If you do not agree, please do not use{' '}
        {SITE.name}.
      </p>
    ),
  },
  {
    id: 'role',
    title: 'What TuitionBD does — and does not do',
    body: (
      <>
        <p>
          {SITE.name} is a platform for finding each other. We are not an employer, agency or
          school, and we are not a party to the arrangement between a guardian and a tutor. The
          guardian and tutor decide the rate, schedule and any other terms between themselves.
        </p>
        <p>
          We do not guarantee the quality of any lesson, the conduct of any user, or that a post
          will receive bids or that a bid will be accepted.
        </p>
      </>
    ),
  },
  {
    id: 'accounts',
    title: 'Your account',
    body: (
      <ul>
        <li>You sign in with a Google account, and you are responsible for keeping it secure.</li>
        <li>You must give accurate information about yourself, your students and your teaching.</li>
        <li>
          You must be at least 18 to create an account. Students are represented by their guardian.
        </li>
        <li>One person, one account. Do not create accounts for someone else without their consent.</li>
      </ul>
    ),
  },
  {
    id: 'guardians',
    title: 'Guardians',
    body: (
      <ul>
        <li>Posts must describe a real tuition need, with an honest budget and location.</li>
        <li>
          The contact number you give with a post is shared with the tutor whose bid you accept.
        </li>
        <li>Ratings and reviews must reflect your genuine experience with the tutor.</li>
      </ul>
    ),
  },
  {
    id: 'tutors',
    title: 'Tutors',
    body: (
      <ul>
        <li>
          Your profile — institution, experience, subjects and qualifications — must be truthful.
        </li>
        <li>Only bid on tuitions you are able and willing to take on.</li>
        <li>
          Your phone number is shared with a guardian only once they accept your bid.
        </li>
      </ul>
    ),
  },
  {
    id: 'fees',
    title: 'Fees',
    body: (
      <>
        <p>
          Creating an account, posting a tuition and placing a first bid on a post are free. Bidding
          again on a post after your bid was declined carries a fee, shown before you confirm.
        </p>
        <p>
          Payment for the tuition itself is arranged directly between guardian and tutor.{' '}
          {SITE.name} does not collect or hold tuition fees.
        </p>
      </>
    ),
  },
  {
    id: 'conduct',
    title: 'Things you must not do',
    body: (
      <ul>
        <li>Harass, threaten, discriminate against or deceive other users.</li>
        <li>Post false, misleading, offensive or illegal content.</li>
        <li>Ask for or take money for “confirming” a tuition, or run scams of any kind.</li>
        <li>Use other people’s contact details for anything other than the tuition.</li>
        <li>Scrape, copy or overload the service, or try to get around its privacy rules.</li>
      </ul>
    ),
  },
  {
    id: 'content',
    title: 'Content you post',
    body: (
      <p>
        You keep ownership of what you write — posts, bids, messages, profiles and reviews. You
        give {SITE.name} permission to store and show it to other users as needed to run the
        service. We may remove content that breaks these terms.
      </p>
    ),
  },
  {
    id: 'suspension',
    title: 'Suspension and closing accounts',
    body: (
      <p>
        We may suspend or close an account that breaks these terms or puts other users at risk.
        You can ask us to close your account at any time through <Link to="/support">Support</Link>.
      </p>
    ),
  },
  {
    id: 'liability',
    title: 'Limits of our responsibility',
    body: (
      <p>
        The service is provided “as is”. To the extent the law allows, {SITE.name} is not liable for
        any loss arising from arrangements between users, from what users say or do, or from the
        service being unavailable. Nothing in these terms limits rights you have under the laws of
        Bangladesh that cannot be limited.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: (
      <p>
        We may update these terms as the service changes. The date at the top shows the latest
        version. If a change is significant we will tell you in the app. Continuing to use{' '}
        {SITE.name} after a change means you accept the updated terms.
      </p>
    ),
  },
  {
    id: 'law',
    title: 'Governing law and contact',
    body: (
      <p>
        These terms are governed by the laws of Bangladesh. Questions about them can be sent to{' '}
        {email}.
      </p>
    ),
  },
]

/* ------------------------------------------------------------------ */

const PRIVACY: Section[] = [
  {
    id: 'collect',
    title: 'What we collect',
    body: (
      <ul>
        <li>
          <strong>From Google when you sign in:</strong> your name and email address. We never see
          your Google password.
        </li>
        <li>
          <strong>What you add:</strong> phone number, area and address, and for tutors your
          institution, experience, subjects, classes, availability and rates.
        </li>
        <li>
          <strong>What you do on the service:</strong> tuition posts, student details (class,
          curriculum, subjects and whether the student is a boy or girl), bids, messages, saved
          posts, ratings and reviews, and notifications.
        </li>
        <li>
          <strong>Technical data:</strong> basic request logs kept by our hosting providers, such as
          IP address and browser type.
        </li>
      </ul>
    ),
  },
  {
    id: 'use',
    title: 'How we use it',
    body: (
      <ul>
        <li>To run your account and show your posts, bids and profile to the right people.</li>
        <li>To match tutors with suitable tuitions and send you notifications.</li>
        <li>To let guardians and tutors message each other.</li>
        <li>To keep the service safe, investigate reports and prevent abuse.</li>
        <li>To fix problems and improve the service.</li>
      </ul>
    ),
  },
  {
    id: 'share',
    title: 'Who can see what',
    body: (
      <>
        <ul>
          <li>
            <strong>Tutors</strong> see open tuition posts — classes, subjects, area, address,
            schedule, budget and the guardian’s name.
          </li>
          <li>
            <strong>Guardians</strong> see the profile summary of each tutor who bids on their post.
          </li>
          <li>
            <strong>Phone numbers</strong> stay hidden until a guardian accepts a tutor’s bid. Then
            the two of them, and only they, can see each other’s number.
          </li>
          <li>
            <strong>Reviews</strong> are visible to the tutor they are about, with the guardian’s
            name.
          </li>
        </ul>
        <p>
          We do not sell your personal data. We share it only with the services we use to run{' '}
          {SITE.name} — Google for sign-in, and our web and database hosting providers — or when the
          law requires it.
        </p>
      </>
    ),
  },
  {
    id: 'device',
    title: 'Data stored on your device',
    body: (
      <p>
        To keep you signed in and make screens open faster, the app saves your sign-in token and a
        short-lived copy of pages you have viewed in your browser’s local storage. This copy is
        tied to your account, expires after a week, and is removed when you log out. We do not use
        advertising or tracking cookies.
      </p>
    ),
  },
  {
    id: 'retention',
    title: 'How long we keep it',
    body: (
      <p>
        We keep your data while your account is open. If you ask us to delete your account, we
        delete your personal data, except where we must keep some records to
        resolve a dispute or meet a legal obligation.
      </p>
    ),
  },
  {
    id: 'rights',
    title: 'Your choices and rights',
    body: (
      <ul>
        <li>You can view and edit most of your information from your profile at any time.</li>
        <li>You can ask for a copy of your data, a correction, or deletion of your account.</li>
        <li>
          To do any of these, contact us from the email linked to your account at {email}.
        </li>
      </ul>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: (
      <p>
        Accounts are for adults. Information about students is provided by their guardian, and we
        collect only what is needed to describe the tuition — never the student’s name, photo or
        contact details.
      </p>
    ),
  },
  {
    id: 'security',
    title: 'Security',
    body: (
      <p>
        Data is sent over encrypted connections (HTTPS) and access to it is limited. No service can
        promise perfect security, so please tell us at once if you notice anything suspicious on
        your account.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes and contact',
    body: (
      <p>
        We will update this policy when how we handle data changes, and show the new date at the
        top. Questions or requests: {email}, or WhatsApp from the{' '}
        <Link to="/support">Support</Link> page.
      </p>
    ),
  },
]

export function Terms() {
  return (
    <InfoPage
      eyebrow="Legal"
      title="Terms of use"
      lede="The rules for using TuitionBD, written to be read."
      updated={SITE.policiesUpdated}
    >
      <Doc sections={TERMS} />
    </InfoPage>
  )
}

export function Privacy() {
  return (
    <InfoPage
      eyebrow="Legal"
      title="Privacy policy"
      lede="What we collect, why, who can see it, and how to have it removed."
      updated={SITE.policiesUpdated}
    >
      <Doc sections={PRIVACY} />
    </InfoPage>
  )
}
