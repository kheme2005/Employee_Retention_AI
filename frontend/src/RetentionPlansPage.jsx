import { reviews, reviewState, displayDate, dayKey, zone } from './presentation'
import { useState } from 'react'
import { Columns3, List, Plus } from 'lucide-react'
import { useWork, useTask, label, roles, post, planRows } from './work'
import { Panel, Stats, ReviewBadge, Badge, Pick, Confirm, Empty, Exports, ErrorText } from './Kit'
const states = ['Pending', 'In Progress', 'Completed']
export default function RetentionPlansPage() {
  const { plans, all, create, target, refresh, go, signed, day } = useWork()
  const [board, mode] = useState(false),
    [status, set] = useState(target?.status || ''),
    [review, chooseReview] = useState(target?.review || ''),
    [planId, focusPlan] = useState(target?.plan),
    [priority, filter] = useState(''),
    [source, origin] = useState(''),
    [by, date] = useState(''),
    [archived, archive] = useState(false),
    [q, search] = useState(''),
    [linked, link] = useState(target?.employee_data ? target : null),
    t = useTask()
  const byId = new Map(all.map((x) => [x.id, x]))
  function who(p) {
    if (p.person_id) return byId.get(p.person_id)
    if (!signed && p.employee_number) return byId.get('demo-' + p.employee_number)
  }
  function type(p) {
    return p.person_id ? 'Private' : p.source_type
  }
  const list = plans.filter(
    (p) =>
      !!p.archived === archived &&
      (!planId || p.id === planId) &&
      (!review || reviewState(p, day) === review) &&
      (!source || source === type(p)) &&
      (!status || p.status === status) &&
      (!priority || p.priority === priority) &&
      (!by || (p.target_date && p.target_date <= by)) &&
      (!linked || who(p)?.id === linked.id) &&
      [p.id, label(who(p)), p.employee_number, p.notes, p.department, p.job_role, p.assignee]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()),
  )
  if (review) list.sort((a, b) => dayKey(a.follow_up).localeCompare(dayKey(b.follow_up)))
  const patch = (p, changes) =>
    t.run(async () => {
      await post('/api/retention-plans/' + p.id, changes, 'PATCH')
      await refresh('Plan updated')
    })
  function card(p) {
    const employee = who(p)
    const items = p.action_items,
      checked = p.checked || []
    const overdue = p.status !== 'Completed' && dayKey(p.target_date) && dayKey(p.target_date) < day
    return (
      <article
        key={p.id}
        className="plan stack"
        draggable={!t.busy}
        onDragStart={(e) => e.dataTransfer.setData('text/plan', String(p.id))}
      >
        <header>
          <b>Plan #{p.id}</b>
          <Badge value={p.priority + ' priority'} />
        </header>
        <div className="plan-person">
          {employee?.name && <strong>{employee.name}</strong>}
          <small>
            {employee
              ? 'Employee #' + employee.number
              : p.employee_number
                ? 'Dataset #' + p.employee_number
                : 'Manual input'}
          </small>
        </div>
        <small>
          {p.department} · {p.job_role}
        </small>
        <small>
          Prediction · {p.attrition_probability}% · {p.risk_level} risk
        </small>
        <div className="row">
          <Pick
            title={'Status for plan ' + p.id}
            items={states}
            all={false}
            value={p.status}
            set={(status) => patch(p, { status })}
          />
          {overdue && <span className="review-badge late">Target overdue</span>}
        </div>
        <span>
          {p.assignee || 'Unassigned'} · Target {displayDate(p.target_date)}
        </span>
        {p.follow_up && (
          <div className="row">
            Review {displayDate(p.follow_up)} <ReviewBadge state={reviewState(p, day)} />
          </div>
        )}
        {items.length > 0 && (
          <>
            <progress value={checked.length} max={items.length} />
            <small>
              {checked.length} of {items.length} actions
            </small>
            {items.map((a, i) => (
              <label key={i} className="inline">
                <input
                  type="checkbox"
                  disabled={t.busy}
                  checked={checked.includes(i)}
                  onChange={(e) =>
                    patch(p, {
                      checked: e.target.checked ? [...checked, i] : checked.filter((x) => x !== i),
                    })
                  }
                />
                {a.recommended_action || String(a)}
              </label>
            ))}
          </>
        )}
        {p.notes && <p className="notes">{p.notes}</p>}
        <div className="row plan-actions">
          <button onClick={() => create({ edit: p })}>Edit</button>
          <button onClick={() => go('Retention Outcomes', p)}>Follow up</button>
          <button onClick={() => patch(p, { archived: !archived })}>
            {archived ? 'Restore' : 'Archive'}
          </button>
          <Confirm
            title={'Delete plan #' + p.id + '?'}
            action={async () => {
              await post('/api/retention-plans/' + p.id, null, 'DELETE')
              refresh('Plan deleted')
            }}
          >
            Delete
          </Confirm>
        </div>
      </article>
    )
  }
  return (
    <>
      <Stats
        items={states.map((s) => [
          s,
          plans.filter((p) => !p.archived && p.status === s).length,
          ['Awaiting action', 'Currently in progress', 'Completed plans'][states.indexOf(s)],
          () => {
            archive(false)
            set(s)
          },
        ])}
      />
      <Panel
        title={archived ? 'Archived plans' : 'Action tracker'}
        tools={
          <div className="row">
            <button aria-pressed={!board} onClick={() => mode(false)}>
              <List />
              List
            </button>
            <button
              aria-pressed={board}
              onClick={() => {
                mode(true)
              }}
            >
              <Columns3 />
              Board
            </button>
            <button className="primary" onClick={() => create(linked && !linked.archived ? linked : {})}>
              <Plus />
              New plan
            </button>
          </div>
        }
      >
        <div className="row filters">
          <input
            aria-label="Search plans"
            placeholder="Search plans"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <Pick title="All statuses" items={states} value={status} set={set} />
          <Pick title="All reviews" items={reviews} value={review} set={chooseReview} />
          <Pick title="All priorities" items={roles} value={priority} set={filter} />
          <Pick title="All sources" items={['Manual', 'Dataset', 'Private']} value={source} set={origin} />
          <label>
            Target by
            <input type="date" value={by} onChange={(e) => date(e.target.value)} />
          </label>
          <button onClick={() => archive(!archived)}>{archived ? 'Active' : 'Archived'}</button>
          {planId && <button onClick={() => focusPlan(null)}>Clear plan #{planId}</button>}
          {linked && <button onClick={() => link(null)}>Clear {label(linked)}</button>}
        </div>
        <small>Targets track completion. Follow-up reviews use your calendar day ({zone()}).</small>
        <Exports
          title="Retention plans"
          rows={planRows(list)}
          filters={[q, status, review, planId, priority, source, by, archived ? 'Archived' : 'Active'].join(
            ' ',
          )}
        />
        <ErrorText error={t.error} />
        {board ? (
          <div className={'grid board' + (status ? ' filtered' : '')}>
            {states
              .filter((s) => !status || status === s)
              .map((s) => (
                <section
                  className="stack lane"
                  key={s}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    const p = list.find((x) => String(x.id) === e.dataTransfer.getData('text/plan'))
                    if (p) patch(p, { status: s })
                  }}
                >
                  <h3>{s}</h3>
                  {!list.some((p) => p.status === s) && <Empty>No matching plans</Empty>}
                  {list.filter((p) => p.status === s).map(card)}
                </section>
              ))}
          </div>
        ) : list.length ? (
          <div className="grid duo">{list.map(card)}</div>
        ) : (
          <Empty>No matching plans. Create a plan or adjust filters.</Empty>
        )}
      </Panel>
    </>
  )
}
