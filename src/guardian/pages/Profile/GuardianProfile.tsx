import { useCallback, useMemo } from 'react'
import Profile from '@/shared/pages/Profile/Profile'
import { api } from '@/shared/api/client'
import { useAsync } from '@/shared/api/hooks'
import { initialsOf } from '@/shared/api/adapt'
import { useAuth } from '@/shared/auth/AuthProvider'
import type { ApiGuardianProfile, ApiTuition } from '@/shared/api/types'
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

export default function GuardianProfile() {
  const { user } = useAuth()

  // The same keys the post form and My Tuitions read, so this tab paints at
  // once from what they already fetched and refreshes behind.
  const loadProfile = useCallback(
    (signal: AbortSignal) => api<ApiGuardianProfile>('/profiles/guardian', { signal }),
    [],
  )
  const profile = useAsync(loadProfile, { key: 'profile:guardian' })

  const loadPosts = useCallback(
    (signal: AbortSignal) => api<ApiTuition[]>('/tuitions/mine', { signal }),
    [],
  )
  const posts = useAsync(loadPosts, { key: 'tuitions:mine' })

  const view = useMemo<ProfileView | null>(() => {
    const p = profile.data
    if (!p || !user) return null

    const all = posts.data ?? []
    const bids = all.reduce((n, post) => n + post.bid_count, 0)
    const hired = all.filter((post) => post.status === 'filled').length
    const students = all.reduce((n, post) => n + post.students.length, 0)

    const checks: { done: boolean; nudge: string }[] = [
      {
        done: Boolean(user.phone),
        nudge: 'Add a mobile number — the tutor you accept is given it, and nothing else.',
      },
      { done: Boolean(p.area), nudge: 'Add your area so we can show it to nearby tutors.' },
      {
        done: Boolean(p.default_address),
        nudge: 'Save a default address — it pre-fills every post you make.',
      },
      { done: Boolean(p.email), nudge: 'Add an email so we can reach you if SMS fails.' },
      { done: all.length > 0, nudge: 'Post your first tuition and tutors will start bidding.' },
    ]
    const done = checks.filter((c) => c.done).length
    const next = checks.find((c) => !c.done)

    return {
      name: p.full_name,
      initials: initialsOf(p.full_name),
      roleLabel: 'Guardian',
      meta: p.area ? `Guardian in ${p.area}` : 'Area not set yet',
      memberSince: memberSince(user.created_at),
      completeness: {
        percent: Math.round((done / checks.length) * 100),
        note: next ? next.nudge : 'Your account is complete.',
      },
      stats: [
        { value: String(all.length), label: 'Tuitions posted' },
        { value: String(bids), label: 'Bids received' },
        { value: String(hired), label: 'Tutors hired' },
        { value: String(students), label: 'Students' },
      ],
      details: [
        { label: 'Full name', value: p.full_name },
        { label: 'Mobile', value: prettyPhone(user.phone) },
        { label: 'Email', value: p.email ?? 'Not added' },
        { label: 'Area', value: p.area ?? 'Not added' },
        { label: 'Default address', value: p.default_address ?? 'Not added' },
        { label: 'Preferred language', value: p.preferred_language ?? 'Bangla' },
      ],
      verification: [
        {
          label: 'Google account',
          note: user.email ? `Signed in as ${user.email}` : 'Signed in with Google',
          done: true,
        },
        {
          label: 'Mobile number',
          note: user.phone
            ? 'Shared only with the tutor whose bid you accept'
            : 'Add one in settings — the tutor you accept has no way to reach you without it',
          done: Boolean(user.phone),
        },
      ],
      preferences: [
        { label: 'New bid alerts', note: 'Notify me when a tutor bids on my post', on: true },
        { label: 'Daily summary', note: 'One message a day instead of every bid', on: false },
        { label: 'SMS alerts', note: 'Text me as well as notifying in the app', on: false },
      ],
    }
  }, [profile.data, posts.data, user])

  return (
    <Profile
      profile={view}
      loading={profile.loading}
      error={profile.error}
      backTo="/guardian/tuitions"
      backLabel="All tuitions"
      editTo="/guardian/settings"
    />
  )
}
