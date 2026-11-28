import { Check } from '@/shared/components/Icon/Icon'
import './Stepper.css'

interface Props {
  steps: readonly string[]
  current: number
  /** Jump to a step. The caller decides whether the jump is allowed. */
  onGo: (index: number) => void
  label: string
}

/**
 * Progress through a multi-step form, doubling as navigation.
 *
 * A step already cleared can be jumped back to; going forward is the caller's
 * decision, because only it knows what each step requires. Shared because
 * there are two of these forms — posting a tuition and setting up a teaching
 * profile — and they were drifting apart.
 */
export default function Stepper({ steps, current, onGo, label }: Props) {
  return (
    <ol className="stepper" aria-label={label}>
      {steps.map((text, i) => (
        <li
          key={text}
          className={`stepper__item${i === current ? ' is-current' : ''}${
            i < current ? ' is-done' : ''
          }`}
        >
          <button
            type="button"
            className="stepper__btn"
            onClick={() => onGo(i)}
            aria-current={i === current ? 'step' : undefined}
          >
            <span className="stepper__num" aria-hidden="true">
              {i < current ? <Check /> : i + 1}
            </span>
            <span className="stepper__label">{text}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}
