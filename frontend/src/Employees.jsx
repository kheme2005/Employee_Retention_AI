import { pretty, stamp } from './presentation'
import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { useWork, useTask, roles, options, label, matches, post, directoryRows } from './work'
import { Badge, Panel, Table, Modal, Confirm, Pick, Exports, ErrorText, Empty, EmptyWorkforce } from './Kit'
import { Fields, Snapshot } from './Fields'
import { useApiRead } from './useApi'

export function Directory({ source, risk = false, select, chosen = [], level = '', setLevel }) {
  const { view, go, create, target } = useWork()
  const [q, search] = useState(''),
    [dept, department] = useState(''),
    [role, job] = useState(''),
    [filter, set] = useState(target?.risk || '')
  const value = setLevel ? level : filter
  const rows = source.filter(
    (p) =>
      matches(p, q) &&
      (!dept || p.employee_data.Department === dept) &&
      (!role || p.employee_data.JobRole === role) &&
      (!value || (p.risk_level || 'Unscored') === value),
  )
  return (
    <Panel
      title={risk ? 'Risk ranking' : 'Employee directory'}
      tools={
        <Exports
          title={risk ? 'Risk analytics' : 'Employees'}
          rows={directoryRows(rows)}
          filters={[q, dept, role, value].filter(Boolean).join(' / ') || 'All'}
        />
      }
    >
      <div className="row filters">
        <input
          placeholder="Search employees"
          aria-label="Filter employees"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <Pick
          title="All departments"
          items={options(source, (p) => p.employee_data.Department)}
          value={dept}
          set={department}
        />
        <Pick
          title="All roles"
          items={options(source, (p) => p.employee_data.JobRole)}
          value={role}
          set={job}
        />
        <Pick title="All risk levels" items={[...roles, 'Unscored']} value={value} set={setLevel || set} />
      </div>
      {select && (
        <button onClick={() => select(rows.map((p) => p.id))}>Select all {rows.length} matching</button>
      )}
      <Table
        key={[q, dept, role, value].join()}
        rows={rows}
        className="risk-table"
        columns={[
          ...(select
            ? [
                [
                  'Pick',
                  (p) => (
                    <input
                      type="checkbox"
                      aria-label={'Select ' + label(p)}
                      checked={chosen.includes(p.id)}
                      onChange={(e) =>
                        select(e.target.checked ? [...chosen, p.id] : chosen.filter((x) => x !== p.id))
                      }
                    />
                  ),
                ],
              ]
            : []),
          [
            'Employee',
            (p) => (
              <button className="link" onClick={() => view(p)}>
                <span className="initial">{p.name ? p.name.slice(0, 2).toUpperCase() : '#'}</span>
                {label(p)}
              </button>
            ),
            (p) => p.name || p.number,
          ],
          ['Department', (p) => p.employee_data.Department, (p) => p.employee_data.Department],
          ['Role', (p) => p.employee_data.JobRole, (p) => p.employee_data.JobRole],
          [
            'Score',
            (p) =>
              p.risk_level ? (
                <div>
                  {p.attrition_probability}%
                  <progress className={p.risk_level} value={p.attrition_probability} max="100" />
                </div>
              ) : (
                '—'
              ),
            (p) => p.attrition_probability,
          ],
          ['Risk', (p) => <Badge value={p.risk_level} />, (p) => p.risk_level],
          [
            'Actions',
            (p) => (
              <div className="row">
                <button onClick={() => view(p)}>Profile</button>
                {!p.archived && (
                  <>
                    <button onClick={() => go('Predictions', p)}>Predict</button>
                    <button onClick={() => create(p)}>Plan</button>
                  </>
                )}
              </div>
            ),
          ],
        ]}
      />
    </Panel>
  )
}
function Editor({ person, close }) {
  const [data, change] = useState(person?.employee_data || {}),
    t = useTask(),
    { refresh } = useWork()
  return (
    <Modal drawer title={person ? 'Edit employee' : 'Add employee'} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          t.run(async () => {
            await post(
              '/api/work/people' + (person ? '/' + person.id : ''),
              {
                employee_data: data,
                name: f.get('name'),
                number: f.get('number'),
                actual: f.get('actual') || null,
              },
              person ? 'PATCH' : 'POST',
            )
            await refresh('Employee saved')
            close()
          })
        }}
      >
        <p>
          Use fictional records only. All model fields are required. Editing clears the current score and
          preserves saved history.
        </p>
        <div className="grid fields">
          <label>
            Employee number *<input required name="number" maxLength={64} defaultValue={person?.number} />
          </label>
          <label>
            Name
            <input name="name" maxLength={100} defaultValue={person?.name} />
          </label>
          <label>
            Historical attrition
            <select name="actual" defaultValue={person?.actual || ''}>
              <option value="">Unknown</option>
              <option>Yes</option>
              <option>No</option>
            </select>
          </label>
        </div>
        <Fields data={data} change={change} />
        <ErrorText error={t.error} />
        <button className="primary" disabled={t.busy}>
          Save employee
        </button>
      </form>
    </Modal>
  )
}
export function Profile({ person: p }) {
  const { signed, view, plans, go, create, refresh } = useWork(),
    [editing, edit] = useState(false),
    [insight, show] = useState(null),
    t = useTask()
  const history = useApiRead('/api/history')
  const links = plans.filter((r) =>
    signed ? r.person_id === p.id : String(r.employee_number) === p.number,
  )
  const records =
    history.data?.records.filter((r) =>
      signed ? r.person_id === p.id : String(r.benchmark_number) === p.number,
    ) || []
  const close = () => view(null)
  if (editing) return <Editor person={p} close={close} />
  return (
    <Modal drawer title={label(p)} close={close}>
      <div className="stack">
        <div className="row">
          <Badge value={p.risk_level} />
          {p.risk_level && 'Latest score ' + p.attrition_probability + '%'}
          <small>
            {p.employee_data.Department} · {p.employee_data.JobRole}
          </small>
        </div>
        {p.updated && <small>Updated {stamp(p.updated)}</small>}
        <div className="row">
          {!p.archived && (
            <>
              <button className="primary" onClick={() => go('Predictions', p)}>
                Quick prediction
              </button>
              <button onClick={() => go('What-If Simulator', p)}>Simulator</button>
              <button
                onClick={() => {
                  close()
                  create(p)
                }}
              >
                Create plan
              </button>
              <button onClick={() => go('Model Insights', p)}>Model insights</button>
            </>
          )}
          {signed && (
            <>
              {!p.archived && <button onClick={() => edit(true)}>Edit</button>}
              <Confirm
                title={p.archived ? 'Restore employee?' : 'Archive employee?'}
                action={async () => {
                  await post('/api/work/people/' + p.id, { archived: !p.archived }, 'PATCH')
                  await refresh('Directory updated')
                  close()
                }}
              >
                {p.archived ? 'Restore' : 'Archive'}
              </Confirm>
            </>
          )}
        </div>
        <Panel title="Prediction and contributing factors">
          <button
            disabled={t.busy}
            onClick={() =>
              t.run(async () =>
                show(await post('/api/insights/manual', { employee_data: p.employee_data })),
              )
            }
          >
            Explain current inputs
          </button>
          {insight?.top_contributors.slice(0, 5).map((x) => (
            <p key={x.feature}>
              {pretty(x.feature)} · {x.contribution} log-odds
            </p>
          ))}
          {insight?.retention_recommendations.map((r) => (
            <p key={r.feature}>{r.recommended_action}</p>
          ))}
        </Panel>
        <Panel title="Associated activity" className="activity">
          <ErrorText error={history.error} retry={history.retry} />
          <button onClick={() => go('Prediction History', p)}>
            Prediction history ({records.length})
          </button>{' '}
          <button onClick={() => go('Retention Plans', p)}>Retention plans ({links.length})</button>
          {records.slice(0, 4).map((r) => (
            <p key={r.id}>
              {stamp(r.created_at)} · {r.attrition_probability}%
            </p>
          ))}
          {links.map((r) => (
            <p key={r.id}>
              Plan #{r.id} · {r.status}
            </p>
          ))}
        </Panel>
        <Snapshot data={p.employee_data} />
      </div>
    </Modal>
  )
}
export default function Employees() {
  const { all, signed, account, go, target } = useWork(),
    [archived, set] = useState(false),
    [adding, add] = useState(signed && target?.add === true)
  const source = all.filter((p) => !!p.archived === archived)
  if (!archived && !source.length) {
    return (
      <>
        <EmptyWorkforce onAdd={() => add(true)} />
        {all.length > 0 && <button onClick={() => set(true)}>Show archived</button>}
        {adding && <Editor close={() => add(false)} />}
      </>
    )
  }
  return (
    <>
      <div className="row">
        {signed ? (
          <>
            <button className="primary" onClick={() => add(true)}>
              <UserPlus />
              Add employee
            </button>
            <button onClick={() => go('Import & Bulk Prediction')}>Import</button>
            <button onClick={() => set(!archived)}>{archived ? 'Show active' : 'Show archived'}</button>
          </>
        ) : (
          <>
            <p>Read-only benchmark profiles</p>
            <button onClick={account}>Manage a private workforce</button>
          </>
        )}
      </div>
      {source.length ? <Directory source={source} /> : <Empty>No archived employees.</Empty>}
      {adding && <Editor close={() => add(false)} />}
    </>
  )
}
