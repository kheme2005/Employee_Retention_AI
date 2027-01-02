import { useState } from 'react'
import { useWork, group, pct, roles, label } from './work'
import { Directory } from './Employees'
import { Ring } from './Charts'
import { Stats, Panel, Table, Empty, EmptyWorkforce } from './Kit'
export default function RiskAnalyticsPage() {
  const { people, view } = useWork(),
    [risk, set] = useState('')
  if (!people.length) return <EmptyWorkforce />
  const rows = people
    .filter((p) => p.risk_level)
    .sort((a, b) => b.attrition_probability - a.attrition_probability)
  const departments = group(people, (p) => p.employee_data.Department).map(([name, members]) => ({
    name,
    size: members.length,
    scored: members.filter((p) => p.risk_level),
  }))
  const data = roles.map((k) => [k, rows.filter((p) => p.risk_level === k).length, k])
  return (
    <>
      <Stats
        items={[
          ['Scored', rows.length, people.length - rows.length + ' unscored', () => set('')],
          ...data.map(([k, n]) => [k + ' risk', n, pct(n, rows.length), () => set(k)]),
        ]}
      />
      {rows.length ? (
        <>
          <div className="grid duo">
            <Ring title="Risk distribution" data={data} />
            <Panel title="Department risk mix">
              <small>
                Each rate uses scored employees in that department. Small samples can make comparisons
                unstable.
              </small>
              <Table
                rows={departments}
                columns={[
                  ['Department', (r) => r.name],
                  ['Scored / total', (r) => r.scored.length + ' / ' + r.size],
                  ['Unscored', (r) => r.size - r.scored.length],
                  ...roles.map((k) => [
                    k,
                    ({ scored: a }) => {
                      if (!a.length) return '—'
                      const n = a.filter((p) => p.risk_level === k).length
                      return (
                        <span
                          className={'heat ' + k}
                          style={{ '--weight': pct(n, a.length) }}
                          title={n + ' of ' + a.length}
                        >
                          {n} · {pct(n, a.length)}
                        </span>
                      )
                    },
                  ]),
                ]}
              />
            </Panel>
          </div>
          <button className="line" onClick={() => view(rows[0])}>
            Highest score · {label(rows[0])} · {rows[0].attrition_probability}% · Review profile
          </button>
        </>
      ) : (
        <Empty>Run predictions to see risk distribution</Empty>
      )}
      <Directory
        source={[...rows, ...people.filter((p) => !p.risk_level)]}
        risk
        level={risk}
        setLevel={set}
      />
    </>
  )
}
