import { useCallback, useState } from 'react'
import type { FormEvent, RefObject } from 'react'

/** Which field is wrong, named by the `data-field` on its wrapper. */
export interface FieldProblem {
  field: string
  message: string
}

/**
 * One problem at a time, shown at the field it is about.
 *
 * The forms used to put every complaint in a red box at the bottom, which on a
 * phone was below the fold — the reader pressed Next, nothing visibly
 * happened, and the reason was off screen. Now the message sits under the
 * field, the page scrolls to it, and the field takes focus. Editing that
 * field clears it.
 */
export function useFieldProblem(formRef: RefObject<HTMLFormElement | null>) {
  const [problem, setProblem] = useState<FieldProblem | null>(null)

  const show = useCallback(
    (next: FieldProblem) => {
      setProblem(next)
      // Two frames: one for the render that unhides the step, one for the
      // message to be laid out, so the scroll lands on the final position.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const box = formRef.current?.querySelector<HTMLElement>(
            `[data-field="${next.field}"]`,
          )
          if (!box) return
          box.scrollIntoView({ block: 'center', behavior: 'smooth' })
          box
            .querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea')
            ?.focus({ preventScroll: true })
        }),
      )
    },
    [formRef],
  )

  const clear = useCallback(() => setProblem(null), [])

  /** Wire to the form's onInput/onChange: fixing the field clears its flag. */
  const onEdit = useCallback(
    (event: FormEvent) => {
      if (!problem) return
      const box = (event.target as HTMLElement).closest<HTMLElement>('[data-field]')
      if (box?.dataset.field === problem.field) setProblem(null)
    },
    [problem],
  )

  /** The message for one field, or null. */
  const messageFor = useCallback(
    (field: string) => (problem?.field === field ? problem.message : null),
    [problem],
  )

  return { problem, show, clear, onEdit, messageFor }
}
