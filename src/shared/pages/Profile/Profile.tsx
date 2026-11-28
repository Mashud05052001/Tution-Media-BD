import { Link, useNavigate } from 'react-router-dom'
import { Check, Clock } from '@/shared/components/Icon/Icon'
import PageHeader from '@/shared/components/ui/PageHeader'
import SkeletonCards from '@/shared/components/ui/Skeleton'
import { useAuth } from '@/shared/auth/AuthProvider'
import type { ProfileView } from '@/shared/types'
import './Profile.css'

interface Props {
  /** Null while the role wrapper is still fetching, or if the fetch failed. */
  profile: ProfileView | null
  loading?: boolean
  error?: string | null
  /** Where the back link goes, since each role has its own home. */
  backTo: string
  backLabel: string
  /** Where "Edit profile" leads; a plain label when the role has no editor. */
  editTo?: string
}

export default function Profile({ profile, loading, error, backTo, backLabel, editTo }: Props) {
  const navigate = useNavigate()
  const { logout } = useAuth()

  function signOut() {
    logout()
    navigate('/login', { replace: true })
  }

  if (loading || (!profile && !error)) {
    return (
      <main className="page prof">
        <PageHeader title="Your profile" back={{ to: backTo, label: backLabel }} />
        <SkeletonCards count={2} />
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="page prof">
        <p className="prof__error" role="alert">
          {error ?? 'Could not load your profile.'}
        </p>
      </main>
    )
  }

  return (
    <main className="page prof">
      <PageHeader title="Your profile" back={{ to: backTo, label: backLabel }} />

      <header className="prof__head">
        <span className="prof__avatar" aria-hidden="true">
          {profile.initials}
        </span>
        <div className="prof__headText">
          <div className="prof__nameRow">
            <h1 className="prof__name">{profile.name}</h1>
            <span className="prof__role">{profile.roleLabel}</span>
          </div>
          <p className="prof__meta">{profile.meta}</p>
          <p className="prof__since">{profile.memberSince}</p>
        </div>
        {editTo ? (
          <Link className="prof__edit" to={editTo}>
            Edit profile
          </Link>
        ) : (
          <span className="prof__edit">Edit profile</span>
        )}
      </header>

      <div className="prof__meter">
        <div className="prof__meterTop">
          <span className="prof__meterLabel">Profile completeness</span>
          <span className="prof__meterValue">{profile.completeness.percent}%</span>
        </div>
        <div
          className="prof__bar"
          role="progressbar"
          aria-valuenow={profile.completeness.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Profile completeness"
        >
          <span
            className="prof__barFill"
            style={{ width: `${profile.completeness.percent}%` }}
          />
        </div>
        <p className="prof__meterNote">{profile.completeness.note}</p>
      </div>

      <div className="prof__stats">
        {profile.stats.map((stat) =>
          stat.to ? (
            <Link key={stat.label} className="prof__stat prof__stat--link" to={stat.to}>
              <p className="prof__statValue">{stat.value}</p>
              <p className="prof__statLabel">
                {stat.label} <span aria-hidden="true">→</span>
              </p>
            </Link>
          ) : (
            <div key={stat.label} className="prof__stat">
              <p className="prof__statValue">{stat.value}</p>
              <p className="prof__statLabel">{stat.label}</p>
            </div>
          ),
        )}
      </div>

      <div className="prof__grid stagger">
        <section className="prof__card">
          <h2 className="prof__cardTitle">Account details</h2>
          <dl className="prof__details">
            {profile.details.map((row) => (
              <div key={row.label} className="prof__detail">
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="prof__card">
          <h2 className="prof__cardTitle">Verification</h2>
          <ul className="prof__verify">
            {profile.verification.map((item) => (
              <li key={item.label} className={`prof__verifyRow${item.done ? ' is-done' : ''}`}>
                <span className="prof__verifyIcon" aria-hidden="true">
                  {item.done ? <Check /> : <Clock />}
                </span>
                <span className="prof__verifyText">
                  <span className="prof__verifyLabel">{item.label}</span>
                  <span className="prof__verifyNote">{item.note}</span>
                </span>
                <span className={`prof__verifyState${item.done ? ' is-done' : ''}`}>
                  {item.done ? 'Verified' : 'Pending'}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {profile.chipGroups && (
          <section className="prof__card prof__card--wide">
            <h2 className="prof__cardTitle">What you teach</h2>
            <div className="prof__groups">
              {profile.chipGroups.map((group) => (
                <div key={group.label} className="prof__group">
                  <p className="prof__groupLabel">{group.label}</p>
                  <ul className="prof__chips">
                    {group.items.map((item) => (
                      <li key={item} className="prof__chip">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="prof__card prof__card--wide">
          <h2 className="prof__cardTitle">Notifications</h2>
          <ul className="prof__prefs">
            {profile.preferences.map((pref) => (
              <li key={pref.label} className="prof__pref">
                <span className="prof__prefText">
                  <span className="prof__prefLabel">{pref.label}</span>
                  <span className="prof__prefNote">{pref.note}</span>
                </span>
                <label className="prof__switch">
                  <input type="checkbox" defaultChecked={pref.on} />
                  <span className="prof__track" aria-hidden="true">
                    <span className="prof__thumb" />
                  </span>
                  <span className="sr-only">{pref.label}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="prof__foot">
        <button className="prof__logout" type="button" onClick={signOut}>
          Log out
        </button>
      </div>
    </main>
  )
}
