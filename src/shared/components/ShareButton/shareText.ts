/** The words that go ahead of the link — what a friend needs to decide to tap it. */
export function tuitionShareText(t: {
  classes: string[]
  subjects: string[]
  area: string
  days: number
  money: string
  code: string
}): string {
  const subjects = t.subjects.slice(0, 4).join(', ')
  const parts = [
    `Tuition available: ${t.classes.join(' + ')} in ${t.area}`,
    subjects && `Subjects: ${subjects}`,
    `${t.days} ${t.days === 1 ? 'day' : 'days'}/week · ${t.money}/month`,
    `Code ${t.code} on TuitionBD`,
  ]
  return parts.filter(Boolean).join('\n')
}

/** Where a shared post opens — the tutor's bid sheet, which works from a cold link. */
export function tuitionShareUrl(id: string | number): string {
  return `${window.location.origin}/tutor/bid/${id}`
}
