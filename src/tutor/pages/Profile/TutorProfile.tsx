import { useCallback, useMemo } from 'react'
import Profile from '@/shared/pages/Profile/Profile'
import { api } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { dayLabels, initialsOf, taka } from '@/shared/api/adapt'
import { useAuth } from '@/shared/auth/AuthProvider'
import { CURRICULA } from '@/shared/data/tuitions'
import type { ApiBid, ApiTutorProfile } from '@/shared/api/types'
import type { ProfileView } from '@/shared/types'

function memberSince(iso: string): string {
  return `Member since ${new Date(iso).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  })}`
}

function prettyPhone(phone: string | null): string {
  if (!phone) return 'Not added'
  const d = phone.replace(/^0/, '')
  return `+880 ${d.slice(0, 4)} ${d.slice(4)}`
}

/**
 * Rewards the sections a tutor can actually fill in — the nudge names the
 * emptiest one, so the bar is never just decoration.
 */
function completenessOf(p: ApiTutorProfile): ProfileView['completeness'] {
  const checks: { done: boolean; nudge: string }[] = [
    { done: Boolean(p.institution), nudge: 'Add your institution — guardians look for it first.' },
    { done: p.subjects.length > 0, nudge: 'Add the subjects you teach so we can match you.' },
    { done: p.areas.length > 0, nudge: 'Add the areas you can travel to.' },
    { done: p.classes.length > 0, nudge: 'Say which classes and levels you can take.' },
    { done: Boolean(p.bio), nudge: 'Write a short bio — it shows on every bid you place.' },
    { done: p.free_days.length > 0, nudge: 'Mark the days you are free to teach.' },
    { done: Boolean(p.rate_from), nudge: 'Set the monthly rate you usually expect.' },
  ]
  const done = checks.filter((c) => c.done).length
  const next = checks.find((c) => !c.done)
  return {
    percent: Math.round((done / checks.length) * 100),
    note: next ? next.nudge : 'Your profile is complete — guardians see all of it before accepting.',
  }
}

export default function TutorProfile() {
  const { user } = useAuth()

  // Keyed, so coming back to this tab paints at once and refreshes behind.
  // The profile key is the one the board and the setup form already share.
  const loadProfile = useCallback(
    (signal: AbortSignal) => api<ApiTutorProfile>('/profiles/tutor', { signal }),
    [],
  )
  const profile = useAsync(loadProfile, { key: 'profile:tutor' })

  const loadBids = useCallback(
    (signal: AbortSignal) => api<ApiBid[]>('/bids/mine', { signal }),
    [],
  )
  const bids = useAsync(loadBids, { key: 'bids:mine' })

  const view = useMemo<ProfileView | null>(() => {
    const p = profile.data
    if (!p || !user) return null

    const accepted = (bids.data ?? []).filter((b) => b.status === 'accepted').length
    const rate =
      p.rate_from && p.rate_to
        ? `${taka(p.rate_from)} – ${taka(p.rate_to)} / month`
        : p.rate_from
          ? `from ${taka(p.rate_from)} / month`
          : 'Not set'

    const curricula = p.curricula
      .map((id) => CURRICULA.find((c) => c.id === id)?.label ?? id)
      .filter(Boolean)

    return {
      name: p.full_name,
      initials: initialsOf(p.full_name),
      roleLabel: 'Tutor',
      meta: p.institution ?? 'Institution not added yet',
      memberSince: memberSince(user.created_at),
      completeness: completenessOf(p),
      chipGroups: [
        { label: 'Subjects', items: p.subjects },
        { label: 'Classes and levels', items: p.classes },
        { label: 'Curricula', items: curricula },
        { label: 'Areas', items: p.areas },
        { label: 'Free on', items: dayLabels(p.free_days) },
      ].filter((group) => group.items.length > 0),
      stats: [
        { value: String(p.review_count), label: 'Reviews', to: '/tutor/reviews' },
        {
          value: p.rating != null ? p.rating.toFixed(1) : '—',
          label: 'Average rating',
          to: '/tutor/reviews',
        },
        {
          value: p.experience_years != null ? `${p.experience_years} yrs` : '—',
          label: 'Teaching',
        },
        { value: String((bids.data ?? []).length), label: 'Bids placed' },
      ],
      details: [
        { label: 'Full name', value: p.full_name },
        { label: 'Mobile', value: prettyPhone(user.phone) },
        { label: 'Institution', value: p.institution ?? 'Not added' },
        { label: 'Teaches', value: p.subjects.join(', ') || 'Not added' },
        { label: 'Areas', value: p.areas.join(', ') || 'Not added' },
        { label: 'Usual rate', value: rate },
        { label: 'Tuitions won', value: String(accepted) },
      ],
      verification: [
        {
          label: 'Student email',
          note: user.email
            ? `${user.email} — checked against Google on every sign-in`
            : 'Signed in with Google',
          done: true,
        },
        {
          label: 'Mobile number',
          note: user.phone
            ? 'Guardians see this only after they accept your bid'
            : 'Add one from your teaching profile so guardians can reach you',
          done: Boolean(user.phone),
        },
      ],
      preferences: [
        { label: 'New tuition alerts', note: 'Notify me about posts in my areas', on: true },
        { label: 'Only matching subjects', note: 'Skip posts outside what I teach', on: true },
        { label: 'SMS alerts', note: 'Text me when a guardian shortlists me', on: false },
      ],
    }
  }, [profile.data, bids.data, user])

  return (
    <Profile
      profile={view}
      loading={profile.loading}
      error={profile.error}
      backTo="/tutor/tuitions"
      backLabel="Find tuitions"
      editTo="/tutor/setup"
    />
  )
}
