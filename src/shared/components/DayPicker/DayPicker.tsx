import { WEEK_DAYS } from '@/shared/data/guardian'
import './DayPicker.css'

interface Props {
  /** Day ids that start out selected, e.g. ['sat', 'mon', 'wed']. */
  defaultDays?: string[]
  /** Field name the checked days are submitted under — FormData.getAll(name). */
  name?: string
}

/** Saturday-first, as the week runs in Bangladesh. */
export default function DayPicker({ defaultDays = [], name = 'days' }: Props) {
  return (
    <div className="dpicker">
      {WEEK_DAYS.map((day) => (
        <label key={day.id} className="dpicker__day">
          <input
            type="checkbox"
            name={name}
            value={day.id}
            className="dpicker__input"
            defaultChecked={defaultDays.includes(day.id)}
          />
          {day.label}
        </label>
      ))}
    </div>
  )
}
