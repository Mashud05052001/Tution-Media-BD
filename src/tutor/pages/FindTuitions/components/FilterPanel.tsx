import type { ReactNode } from 'react'
import { AREAS, CURRICULA, SORTS, TIMES } from '@/shared/data/tuitions'
import { ChevronDown } from '@/shared/components/Icon/Icon'
import type { BoardFilters } from '../FindTuitions'
import './FilterPanel.css'

interface Props {
  filters: BoardFilters
  onChange: (next: BoardFilters) => void
  activeCount: number
}

/** Maps the sort labels shown in the sidebar onto the API's sort values. */
const SORT_VALUE: Record<string, string> = {
  Newest: 'newest',
  'Highest Pay': 'pay',
  'Most Bids': 'most_bids',
  'Fewest Bids': 'fewest_bids',
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
}

interface SectionProps {
  title: string
  /** How many options inside are narrowing the board, shown on the summary. */
  count?: number
  /** Shown instead of a count where one value reads better than a tally. */
  value?: string
  children: ReactNode
}

/**
 * One foldable section.
 *
 * A native details/summary, so the open state lives in the DOM: no state to
 * thread down from the board, and no re-render of the list on every fold.
 * Area alone is twenty-one rows, which pushed curriculum, time and pay off
 * the bottom of the sidebar — so they all start closed and the panel opens as
 * a list of five headings you can take in at once.
 *
 * A folded section still has to say whether it is doing anything, which is
 * what `count` and `value` are for.
 */
function Section({ title, count, value, children }: SectionProps) {
  return (
    // `open` is deliberately not passed. React treats it as a controlled
    // attribute, and this panel re-renders on every filter click — so a
    // section the reader had opened could be snapped shut underneath them
    // mid-selection. Omitting it leaves the state entirely with the DOM,
    // which is where a disclosure's state belongs anyway, and closed is what
    // a <details> without the attribute already is.
    <details className="fsec">
      <summary className="fsec__head">
        <span className="fsec__title">{title}</span>
        {value !== undefined && <span className="fsec__value">{value}</span>}
        {count !== undefined && count > 0 && <span className="fsec__count">{count}</span>}
        <ChevronDown className="fsec__chevron" />
      </summary>
      <div className="fsec__body">{children}</div>
    </details>
  )
}

export default function FilterPanel({ filters, onChange, activeCount }: Props) {
  const patch = (next: Partial<BoardFilters>) => onChange({ ...filters, ...next })

  const sortLabel = Object.keys(SORT_VALUE).find((l) => SORT_VALUE[l] === filters.sort)
  const timeLabel = filters.timeOfDay
    ? TIMES.find((t) => t.id === filters.timeOfDay)?.label
    : undefined

  return (
    <div className="fpanel">
      <div className="fpanel__top">
        <h2 className="fpanel__title">Filters</h2>
        {activeCount > 0 && (
          <button
            type="button"
            className="fpanel__clear"
            onClick={() =>
              onChange({
                areas: [],
                curricula: [],
                timeOfDay: '',
                minBudget: 0,
                q: '',
                hideBidden: false,
                sort: filters.sort,
              })
            }
          >
            Clear {activeCount}
          </button>
        )}
      </div>

      {/* Not foldable: one switch has nothing to fold away, and once a tutor
          has bid on a few posts this is the control they reach for most, so
          it stays where it can be seen. */}
      <label className="fswitch">
        <input
          type="checkbox"
          className="fswitch__input"
          checked={filters.hideBidden}
          onChange={(e) => patch({ hideBidden: e.target.checked })}
        />
        <span className="fswitch__track" aria-hidden="true">
          <span className="fswitch__knob" />
        </span>
        <span className="fswitch__text">
          Hide ones I have bid on
          <span className="fswitch__hint">A declined bid still comes back here</span>
        </span>
      </label>

      <Section title="Sort by" value={sortLabel}>
        <div className="fpanel__stack">
          {SORTS.map((label) => (
            <label key={label} className="fopt fopt--solid">
              <input
                type="radio"
                name="sort"
                className="fopt__input"
                checked={filters.sort === SORT_VALUE[label]}
                onChange={() => patch({ sort: SORT_VALUE[label] })}
              />
              <span className="fopt__label">{label}</span>
              <svg className="fopt__check" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="m5 13 4 4 10-10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </label>
          ))}
        </div>
      </Section>

      <Section title="Area" count={filters.areas.length}>
        <div className="fpanel__stack fpanel__stack--scroll" role="group" aria-label="Area">
          <label className="fopt">
            <input
              type="checkbox"
              className="fopt__input"
              checked={filters.areas.length === 0}
              onChange={() => patch({ areas: [] })}
            />
            <span className="fopt__label">All areas</span>
            <span className="fopt__mark" aria-hidden="true" />
          </label>
          {AREAS.map((area) => (
            <label key={area} className="fopt">
              <input
                type="checkbox"
                className="fopt__input"
                checked={filters.areas.includes(area)}
                onChange={() => patch({ areas: toggle(filters.areas, area) })}
              />
              <span className="fopt__label">{area}</span>
              <span className="fopt__mark" aria-hidden="true" />
            </label>
          ))}
        </div>
      </Section>

      <Section title="Curriculum" count={filters.curricula.length}>
        <div className="fpanel__stack" role="group" aria-label="Curriculum">
          <label className="fopt">
            <input
              type="checkbox"
              className="fopt__input"
              checked={filters.curricula.length === 0}
              onChange={() => patch({ curricula: [] })}
            />
            <span className="fopt__label">All curricula</span>
            <span className="fopt__mark" aria-hidden="true" />
          </label>
          {CURRICULA.map((curriculum) => (
            <label key={curriculum.id} className="fopt">
              <input
                type="checkbox"
                className="fopt__input"
                checked={filters.curricula.includes(curriculum.id)}
                onChange={() => patch({ curricula: toggle(filters.curricula, curriculum.id) })}
              />
              <span
                className="fopt__dot"
                style={{ background: curriculum.color }}
                aria-hidden="true"
              />
              <span className="fopt__label">{curriculum.label}</span>
              <span className="fopt__mark" aria-hidden="true" />
            </label>
          ))}
        </div>
      </Section>

      <Section title="Time of day" value={timeLabel}>
        <div className="fpanel__chips">
          <label className="fchip">
            <input
              type="radio"
              name="time"
              className="fopt__input"
              checked={filters.timeOfDay === ''}
              onChange={() => patch({ timeOfDay: '' })}
            />
            All
          </label>
          {TIMES.map((time) => (
            <label key={time.id} className="fchip">
              <input
                type="radio"
                name="time"
                className="fopt__input"
                checked={filters.timeOfDay === time.id}
                onChange={() => patch({ timeOfDay: time.id })}
              />
              {time.label}
            </label>
          ))}
        </div>
      </Section>

      <Section
        title="Minimum pay"
        value={filters.minBudget === 0 ? 'Any' : `৳${filters.minBudget.toLocaleString('en-US')}+`}
      >
        <input
          type="range"
          className="fpanel__range"
          min={0}
          max={12000}
          step={500}
          value={filters.minBudget}
          aria-label="Minimum monthly pay"
          onChange={(e) => patch({ minBudget: Number(e.target.value) })}
        />
        <div className="fpanel__rangeEnds">
          <span>Any</span>
          <span>৳12,000</span>
        </div>
      </Section>
    </div>
  )
}
