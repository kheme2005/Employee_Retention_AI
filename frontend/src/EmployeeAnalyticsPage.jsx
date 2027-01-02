import { pretty, readable } from './presentation'
import { useState } from 'react'
import { useWork, group, options, pct, directoryRows } from './work'
import { Bars } from './Charts'
import { Stats, Pick, Empty, EmptyWorkforce, Exports } from './Kit'
export default function EmployeeAnalyticsPage() {
  const { people } = useWork(),
    [filters, set] = useState({}),
    [percent, toggle] = useState(false)
  if (!people.length) return <EmptyWorkforce />
  const rows = people.filter(({ employee_data: d }) =>
    Object.entries(filters).every(
      ([k, v]) => !v || (k === 'min' ? d.Age >= +v : k === 'max' ? d.Age <= +v : d[k] === v),
    ),
  )
  const active = Object.entries(filters).filter(([, v]) => v)
  const known = rows.filter((p) => p.actual),
    lost = known.filter((p) => p.actual === 'Yes').length
  return (
    <>
      <div className="row filters analytics-filters">
        {['Department', 'JobRole', 'OverTime'].map((k) => (
          <Pick
            key={k}
            title={{ JobRole: 'All roles', OverTime: 'Any overtime', Department: 'All departments' }[k]}
            items={options(people, (p) => p.employee_data[k])}
            className="analytics-filter"
            value={filters[k] || ''}
            set={(v) => set({ ...filters, [k]: v })}
          />
        ))}
        {['min', 'max'].map((k) => (
          <input
            key={k}
            aria-label={k + ' age'}
            type="number"
            min="18"
            max="60"
            placeholder={k + ' age'}
            value={filters[k] || ''}
            onChange={(e) => set({ ...filters, [k]: e.target.value })}
          />
        ))}
        <button onClick={() => set({})}>Reset</button>
        <button onClick={() => toggle(!percent)}>{percent ? 'Show counts' : 'Show percentages'}</button>
      </div>
      {active.length > 0 && (
        <div className="row">
          {active.map(([k, v]) => (
            <button key={k} onClick={() => set({ ...filters, [k]: '' })}>
              {pretty(k)}
              {['min', 'max'].includes(k) ? ' age' : ''} · {v} ×
            </button>
          ))}
        </div>
      )}
      <Stats
        items={[
          ['Employees', rows.length],
          ['Stayed', known.length ? known.length - lost : '—'],
          ['Left', known.length ? lost : '—'],
          ['Historical attrition', pct(lost, known.length), known.length + ' known labels'],
        ]}
      />
      <Exports
        title="Workforce analytics"
        rows={directoryRows(rows)}
        filters={JSON.stringify(filters)}
        summary={'Historical attrition ' + pct(lost, known.length)}
      />
      {!rows.length ? (
        <Empty>No employees match. Widen the age range or reset filters.</Empty>
      ) : (
        !known.length && <Empty>Historical attrition requires Yes or No labels.</Empty>
      )}
      <div className="grid duo">
        {[
          ['Age distribution', 'Age'],
          ['Department distribution', 'Department'],
          ['Job satisfaction', 'JobSatisfaction'],
          ['Work-life balance', 'WorkLifeBalance'],
          ['Overtime', 'OverTime'],
          ['Predicted risk', 'risk_level'],
        ].map(([title, k]) => (
          <Bars
            key={k}
            title={title}
            total={rows.length}
            percent={percent}
            data={group(rows, (p) => {
              const x = p.employee_data[k]
              return k === 'Age'
                ? x === 60
                  ? '60'
                  : Math.max(18, Math.floor(x / 10) * 10) + '–' + Math.min(60, Math.floor(x / 10) * 10 + 9)
                : (x ?? p.risk_level ?? 'Unscored')
            }).map(([value, a]) => [readable(k, value), a.length])}
          />
        ))}
        {!!known.length &&
          ['Department', 'JobRole'].map((k) => (
            <Bars
              key={k}
              title={'Historical attrition by ' + (k === 'Department' ? 'department' : 'job role')}
              percent={percent}
              data={group(known, (p) => p.employee_data[k]).map(([k, a]) => [
                k,
                a.filter((p) => p.actual === 'Yes').length,
                a.length,
              ])}
            />
          ))}
      </div>
      <p>Compare rates across groups of different sizes. Hover or focus a bar for counts.</p>
    </>
  )
}
