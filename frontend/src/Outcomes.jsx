import { displayDate, zone } from './presentation'
import { useState } from 'react'
import { useWork, useTask, group, post, pct, today, outcomeRows } from './work'
import { Panel, Stats, Table, Exports, ErrorText, Modal, ReviewBadge } from './Kit'
import { Ring } from './Charts'
const states = ['Follow-up Pending', 'Unknown', 'Retained', 'Resigned']
export default function Outcomes() {
  const { plans, outcomes, target, refresh, due, go } = useWork(),
    t = useTask()
  const [from, start] = useState(''),
    [to, end] = useState(''),
    [open, set] = useState(!!target),
    [key, renew] = useState(() => crypto.randomUUID())
  const latest = [...new Map([...outcomes].reverse().map((o) => [o.plan_id, o])).values()]
  const dated = outcomes.filter(
    (o) =>
      ['Retained', 'Resigned'].includes(o.outcome) &&
      o.outcome_date >= from &&
      (!to || o.outcome_date <= to),
  )
  const known = [
    ...new Map(
      [...dated]
        .reverse()
        .sort((a, b) => a.outcome_date.localeCompare(b.outcome_date))
        .map((o) => [o.plan_id, o]),
    ).values(),
  ]
  const linked = new Map()
  for (const entry of known) {
    const id = entry.person_id || entry.employee_number
    if (id && (!linked.has(id) || linked.get(id).outcome_date < entry.outcome_date)) linked.set(id, entry)
  }
  const stayed = [...linked.values()].filter((o) => o.outcome === 'Retained').length
  const retained = known.filter((o) => o.outcome === 'Retained').length
  const costs = outcomes.filter((o) => o.cost != null)
  const overdue = due.filter((p) => p.review === 'Overdue')
  function submit(e) {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget))
    t.run(async () => {
      await post('/api/work/outcomes', {
        ...body,
        cost: body.cost || null,
        follow_up: body.follow_up || null,
        outcome_date: body.outcome_date || null,
        request_id: key,
      })
      renew(crypto.randomUUID())
      set(false)
      refresh('Follow-up recorded')
    })
  }
  return (
    <>
      <Stats
        items={[
          ['Completed plans', plans.filter((p) => p.status === 'Completed').length],
          ['Scheduled reviews', due.length, 'All outstanding reviews'],
          [
            'Overdue reviews',
            overdue.length,
            'Before today',
            () => go('Retention Plans', { review: 'Overdue' }),
          ],
          ['Recorded outcomes', outcomes.length, 'All follow-up entries'],
        ]}
      />
      <Panel title="Outstanding reviews">
        <small>One next review per active plan · {zone()}</small>
        <Table
          rows={due}
          size={5}
          empty="No outstanding reviews"
          columns={[
            [
              'Plan',
              (p) => <button onClick={() => go('Retention Plans', { plan: p.id })}>Plan #{p.id}</button>,
            ],
            ['Department', (p) => p.department],
            ['Next review', (p) => displayDate(p.due)],
            ['Status', (p) => <ReviewBadge state={p.review} />],
          ]}
        />
      </Panel>
      <Panel
        title="Known outcomes"
        tools={
          <button disabled={!plans.length} className="primary" onClick={() => set(true)}>
            Record follow-up
          </button>
        }
      >
        <div className="row">
          <label>
            Outcome from
            <input type="date" value={from} onChange={(e) => start(e.target.value)} />
          </label>
          <label>
            Through
            <input type="date" value={to} onChange={(e) => end(e.target.value)} />
          </label>
        </div>
        <div className="grid duo">
          <div>
            <strong>Per plan · {pct(retained, known.length)} retained</strong>
            <p>
              {retained} retained of {known.length} known · {known.length - retained} resigned
            </p>
          </div>
          <div>
            <strong>Per linked employee · {pct(stayed, linked.size)} retention</strong>
            <p>
              {stayed} retained of {linked.size} known · {linked.size - stayed} resigned
            </p>
          </div>
        </div>
        <small>
          Latest dated retained or resigned result in the selected range per plan or employee. Unlinked
          plans count only by plan. Completion alone does not establish retention or causation.
        </small>
        <Table
          rows={group(known, (o) => o.department)}
          columns={[
            ['Department', (r) => r[0]],
            ['Retained', (r) => r[1].filter((o) => o.outcome === 'Retained').length],
            ['Resigned', (r) => r[1].filter((o) => o.outcome === 'Resigned').length],
          ]}
        />
      </Panel>
      <p>
        All time · {latest.filter((o) => o.outcome === 'Unknown').length} plans with unknown outcomes ·{' '}
        {latest.filter((o) => o.outcome === 'Follow-up Pending').length} pending.{' '}
        {costs.length
          ? 'Recorded cost across ' +
            costs.length +
            ' entries · ' +
            costs.reduce((n, o) => n + o.cost, 0).toLocaleString(undefined, { maximumFractionDigits: 2 })
          : 'No recorded costs.'}
      </p>
      <Ring
        title="Latest follow-up by plan · all time"
        data={states.map((k) => [k, latest.filter((o) => o.outcome === k).length])}
      />
      <Panel
        title="Follow-up history"
        tools={<Exports title="Retention outcomes" rows={outcomeRows(outcomes, plans)} />}
      >
        <Table
          rows={outcomes}
          empty="Create a plan and record its first review."
          columns={[
            ['Plan', (o) => '#' + o.plan_id],
            ['Department', (o) => o.department],
            ['Owner', (o) => o.responsible],
            ['Intervention', (o) => displayDate(o.intervention)],
            ['Outcome', (o) => o.outcome],
            ['Outcome date', (o) => displayDate(o.outcome_date)],
            [
              'Details',
              (o) => (
                <details>
                  <summary>View</summary>
                  {o.action}
                  <p>{o.feedback}</p>
                  <p>{o.notes}</p>Cost · {o.cost ?? '—'}
                </details>
              ),
            ],
          ]}
        />
      </Panel>
      {open && (
        <Modal drawer title="Record follow-up" close={() => set(false)}>
          <form className="stack" onSubmit={submit}>
            <label>
              Plan
              <select name="plan_id" required defaultValue={target?.id}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.id} · {p.department} · {p.job_role}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Responsible person
              <input required name="responsible" defaultValue={target?.assignee} maxLength={100} />
            </label>
            <label>
              Action taken
              <textarea name="action" required maxLength={500} />
            </label>
            <label>
              Intervention date
              <input name="intervention" type="date" max={today()} required />
            </label>
            <label>
              Next follow-up (leave blank to close review)
              <input name="follow_up" type="date" />
            </label>
            <label>
              Cost (optional)
              <input name="cost" type="number" min="0" step=".01" />
            </label>
            <label>
              Employee feedback
              <textarea maxLength={1000} name="feedback" />
            </label>
            <label>
              Notes
              <textarea maxLength={1000} name="notes" />
            </label>
            <label>
              Actual outcome
              <select name="outcome">
                {states.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Outcome date
              <input name="outcome_date" type="date" max={today()} />
            </label>
            <ErrorText error={t.error} />
            <button className="primary" disabled={t.busy}>
              Record outcome
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
