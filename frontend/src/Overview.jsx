import { displayDate, stamp, hasLabels, reviews, zone } from './presentation'
import { Users, UserMinus, ShieldAlert, ListChecks, ScanLine, FileUp, ArrowUpRight } from 'lucide-react'
import { useWork, pct, roles, group, label } from './work'
import { Stats, Panel, Empty, Badge, ReviewBadge } from './Kit'
import { Bars, Ring } from './Charts'
import { useApiRead } from './useApi'
export default function Overview() {
  const { people, go, plans, due, imports, batches, signed, view, thresholds } = useWork()
  const history = useApiRead('/api/history')
  const known = people.filter((p) => p.actual),
    lost = known.filter((p) => p.actual === 'Yes').length,
    scored = people.filter((p) => p.risk_level),
    high = scored
      .filter((p) => p.risk_level === 'High')
      .sort((a, b) => b.attrition_probability - a.attrition_probability)
  const departments = group(people, (p) => p.employee_data.Department)
  const logs = [
    ...imports.map((r) => [r.created, r.count + ' employees imported']),
    ...plans.map((r) => [r.updated_at, 'Plan #' + r.id + ' · ' + r.status]),
    ...batches.map((r) => [r.created, r.results.length + ' employees scored']),
    ...(history.data?.records || [])
      .slice(0, 4)
      .map((r) => [r.created_at, 'Prediction #' + r.id + ' · ' + r.department]),
  ]
    .sort((a, b) => String(b[0]).localeCompare(a[0]))
    .slice(0, 5)
  return (
    <>
      <div className="welcome-section">
        <div>
          <h2>Workforce pulse</h2>
          <p>
            {signed ? 'Your active employee records' : 'Explore the IBM benchmark'} ·{' '}
            {scored.length.toLocaleString()} scored
          </p>
        </div>
        <div className="row">
          <button onClick={() => go('Import & Bulk Prediction')}>
            <FileUp />
            Import employees
          </button>
          <button onClick={() => go('Risk Analytics')}>
            Explore risk
            <ArrowUpRight />
          </button>
          <button className="primary" onClick={() => go('Predictions')}>
            <ScanLine />
            Quick prediction
          </button>
        </div>
      </div>
      <Stats
        items={[
          ['Total employees', people.length, 'Active profiles', () => go('Employees'), Users],

          [
            'Predicted high risk',
            scored.length ? high.length : '—',
            'Model score ≥ ' + thresholds[1] + '%',
            () => go('Employees', { risk: 'High' }),
            ShieldAlert,
          ],
          [
            'Pending plans',
            plans.filter((p) => !p.archived && p.status === 'Pending').length,
            'Awaiting action',
            () => go('Retention Plans', { status: 'Pending' }),
            ListChecks,
          ],
          hasLabels(people)
            ? [
                'Historical attrition',
                pct(lost, known.length),
                lost + ' of ' + known.length + ' labelled',
                () => go('Employee Analytics'),
                UserMinus,
              ]
            : [
                'Overdue reviews',
                due.filter((p) => p.review === 'Overdue').length,
                'Outstanding follow-ups',
                () => go('Retention Plans', { review: 'Overdue' }),
                ListChecks,
              ],
        ]}
      />
      {!people.length && (
        <Empty>Add a fictional employee or import a dataset to populate this workspace.</Empty>
      )}
      <div className="grid duo">
        <Ring
          title="Predicted risk"
          data={roles.map((k) => [k, scored.filter((p) => p.risk_level === k).length, k])}
        />
        <Bars compact title="Workforce by department" data={departments.map(([d, a]) => [d, a.length])} />
        <Panel
          title="Highest predicted risk"
          tools={
            <button className="link" onClick={() => go('Risk Analytics')}>
              View all <ArrowUpRight />
            </button>
          }
        >
          {high.slice(0, 4).map((p) => (
            <button className="line" key={p.id} onClick={() => view(p)}>
              <b>{label(p)}</b>
              <small>{p.employee_data.JobRole}</small>
              <Badge value={'High · ' + p.attrition_probability + '%'} />
            </button>
          ))}
          {!high.length && <Empty>No high-risk scores</Empty>}
        </Panel>
        <Panel
          title="Follow-up reviews"
          tools={
            <button className="link" onClick={() => go('Retention Outcomes')}>
              All reviews
            </button>
          }
        >
          <small>Outstanding · {zone()}</small>
          {reviews.map((state) => {
            const rows = due.filter((p) => p.review === state)
            return (
              <div className="review-group" key={state}>
                <button className="link" onClick={() => go('Retention Plans', { review: state })}>
                  <ReviewBadge state={state} />
                  {rows.length}
                </button>
                {rows.slice(0, 2).map((p) => (
                  <button key={p.id} className="line" onClick={() => go('Retention Plans', { plan: p.id })}>
                    Plan #{p.id} · {p.department}
                    <strong>{displayDate(p.due)}</strong>
                  </button>
                ))}
              </div>
            )
          })}
          {!due.length && <Empty>No scheduled follow-ups</Empty>}
        </Panel>
        {known.length > 0 && (
          <Ring
            title="Historical attrition"
            data={[
              ['Stayed', known.length - lost, 'Low'],
              ['Left', lost, 'High'],
            ]}
          />
        )}
        <Panel title="Recent activity">
          {logs.length ? (
            logs.map(([d, m], i) => (
              <div className="line" key={i}>
                {m}
                <small>{stamp(d)}</small>
              </div>
            ))
          ) : (
            <Empty>No saved activity</Empty>
          )}
        </Panel>
      </div>
    </>
  )
}
