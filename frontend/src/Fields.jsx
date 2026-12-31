import { useState } from 'react'
import { categories, readable } from './presentation'
const guidance = {
  Age: 'Years',
  DistanceFromHome: 'Use the distance scale in your dataset.',
  MonthlyIncome: 'Use the same income units as your source data.',
  DailyRate: 'Daily rate in the source dataset.',
  TrainingTimesLastYear: 'Number of training sessions last year.',
  JobLevel: 'Level 1 to 5',
  StockOptionLevel: 'Level 0 to 3',
  TotalWorkingYears: 'Years across all employers, less than age.',
  YearsAtCompany: 'Cannot exceed total working years.',
}
import { pretty, useWork } from './work'
const groups = [
  'Age Gender MaritalStatus Education EducationField Department JobRole JobLevel BusinessTravel DistanceFromHome',
  'MonthlyIncome DailyRate MonthlyRate HourlyRate PercentSalaryHike StockOptionLevel',
  'TotalWorkingYears YearsAtCompany YearsInCurrentRole YearsSinceLastPromotion YearsWithCurrManager NumCompaniesWorked TrainingTimesLastYear PerformanceRating',
  'EnvironmentSatisfaction JobInvolvement JobSatisfaction RelationshipSatisfaction WorkLifeBalance OverTime',
]
export function Fields({ data, change, step }) {
  const { fields } = useWork()
  const [errors, flag] = useState({})
  return (
    <div className="grid fields">
      {(step == null ? groups.join(' ') : groups[step]).split(' ').map((k) => {
        const f = fields[k],
          max =
            {
              TotalWorkingYears: data.Age ? data.Age - 1 : null,
              YearsAtCompany: data.TotalWorkingYears,
              YearsInCurrentRole: data.YearsAtCompany,
              YearsSinceLastPromotion: data.YearsAtCompany,
              YearsWithCurrManager: data.YearsAtCompany,
            }[k] ?? f.maximum
        const choices =
          f.enum ||
          (categories[k]
            ? Array.from({ length: f.maximum - f.minimum + 1 }, (_, i) => f.minimum + i)
            : null)
        const props = {
          onInvalid: (e) => {
            const node = e.currentTarget
            if (node === node.form?.querySelector('input:invalid,select:invalid')) node.focus()
            const msg = node.validationMessage
            flag((old) => ({ ...old, [k]: msg }))
          },
          'aria-invalid': !!errors[k],
          'aria-describedby': errors[k] ? 'error-' + k : undefined,
          name: k,
          required: true,
          value: data[k] ?? '',
          onChange: (e) => {
            // Clear validation alongside the value. Rendering on input can reset a select before change.
            const raw = e.currentTarget.value
            change({ ...data, [k]: f.enum || raw === '' ? raw : Number(raw) })
            if (errors[k]) flag((old) => ({ ...old, [k]: '' }))
          },
        }
        return (
          <label key={k} title={pretty(k)}>
            {pretty(k)} *
            {choices ? (
              <select {...props}>
                <option value="">Select…</option>
                {choices.map((v) => (
                  <option value={v} key={v}>
                    {readable(k, v)}
                  </option>
                ))}
              </select>
            ) : (
              <input
                {...props}
                type="number"
                min={f.minimum}
                max={max ?? 2147483647}
                placeholder={max != null ? f.minimum + ' – ' + max : 'Minimum ' + f.minimum}
              />
            )}
            {guidance[k] && <small>{guidance[k]}</small>}
            {errors[k] && (
              <small className="field-error" id={'error-' + k} role="alert">
                {errors[k]}
              </small>
            )}
          </label>
        )
      })}
    </div>
  )
}

const sections = [
  'Employee information',
  'Employment details',
  'Compensation',
  'Experience',
  'Satisfaction and engagement',
]
export function Snapshot({ data }) {
  const personal = groups[0].split(' ')
  const sets = [personal.slice(0, 5), personal.slice(5), ...groups.slice(1).map((g) => g.split(' '))]
  const other = Object.keys(data).filter((k) => !sets.flat().includes(k))
  return (
    <div className="stack snapshot">
      {[...sets, other].map((keys, i) => {
        const visible = keys.filter((k) => Object.hasOwn(data, k))
        return visible.length ? (
          <section key={i}>
            <h3>{sections[i] || 'Additional inputs'}</h3>
            <dl className="grid fields">
              {visible.map((k) => (
                <div key={k}>
                  <dt>{pretty(k)}</dt>
                  <dd>{readable(k, data[k])}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null
      })}
    </div>
  )
}
