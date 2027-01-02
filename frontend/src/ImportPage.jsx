import { stamp } from './presentation'
import { useState, useEffect, useRef } from 'react'
import { api } from './api'
import { CloudUpload } from 'lucide-react'
import { Directory } from './Employees'
import { useWork, useTask, post, report, group, roles, batchRows, options } from './work'
import { Panel, Stats, Table, Exports, Badge, Pick, ErrorText } from './Kit'
function Results({ batch }) {
  const { people, view, create } = useWork(),
    [q, set] = useState(''),
    [risk, filter] = useState('')
  const rows = batch.results,
    visible = rows.filter(
      (r) =>
        (!risk || r.risk_level === risk) &&
        [r.number, r.department, r.role].join(' ').toLowerCase().includes(q.toLowerCase()),
    )
  const find = (r) => people.find((p) => p.id === r.id)
  return (
    <Panel
      title="Batch results"
      tools={<Exports title="Bulk prediction" rows={batchRows(visible)} filters={q + ' ' + risk} />}
    >
      <Stats
        items={[
          ['Processed', rows.length],
          ...roles.map((r) => [r, rows.filter((x) => x.risk_level === r).length]),
        ]}
      />
      <p>
        Average score ·{' '}
        {rows.length
          ? (rows.reduce((n, r) => n + r.attrition_probability, 0) / rows.length).toFixed(2) + '%'
          : '—'}{' '}
        · {batch.failed.length} unavailable or changed
      </p>
      {batch.failed.map((k) => (
        <small key={k}>{k} </small>
      ))}
      {group(rows, (r) => r.department).map(([d, list]) => (
        <p key={d}>
          {d} · {roles.map((k) => k + ' ' + list.filter((r) => r.risk_level === k).length).join(' / ')}
        </p>
      ))}
      <div className="row">
        <input placeholder="Search results" value={q} onChange={(e) => set(e.target.value)} />
        <Pick title="All levels" items={roles} value={risk} set={filter} />
      </div>
      <Table
        rows={visible}
        columns={[
          ['Employee', (r) => r.number],
          ['Department', (r) => r.department],
          ['Score', (r) => r.attrition_probability + '%', (r) => r.attrition_probability],
          ['Risk', (r) => <Badge value={r.risk_level} />],
          ['Decision', (r) => r.prediction],
          [
            'Actions',
            (r) =>
              find(r) && (
                <div className="row">
                  <button onClick={() => view(find(r))}>Details</button>
                  <button onClick={() => create(find(r))}>Create plan</button>
                </div>
              ),
          ],
        ]}
      />
    </Panel>
  )
}
export default function ImportPage() {
  const { signed, account, people, fields, imports, batches, refresh } = useWork()
  const [file, store] = useState(),
    [check, preview] = useState(),
    [map, assign] = useState({}),
    [ids, select] = useState([]),
    [save, setSave] = useState(false),
    [progress, set] = useState(0),
    [batch, result] = useState(),
    t = useTask()
  const [job, track] = useState(null),
    active = useRef(null)
  useEffect(() => () => active.current?.abort(), [])
  async function processRows(path, body, total) {
    const request_id = crypto.randomUUID()
    const controller = new AbortController()
    active.current = controller
    let timer
    const status = { total, completed: 0 }
    track({ ...status })
    async function check() {
      try {
        const r = await api('/api/work/progress/' + request_id, { signal: controller.signal })
        if (controller.signal.aborted) return
        status.completed = Math.max(status.completed, r.completed)
        track({ ...status })
        timer = setTimeout(check, 750)
      } catch {
        /* A failed progress read never replays a write. */
      }
    }
    timer = setTimeout(check, 600)
    try {
      return await post('/api/work/' + path, { ...body, request_id })
    } finally {
      clearTimeout(timer)
      controller.abort()
      track(null)
    }
  }
  const columns = ['EmployeeNumber', 'Name', 'Attrition', ...Object.keys(fields)]
  function read(f) {
    if (!f || t.busy) return
    preview(null)
    store(null)
    assign({})
    set(0)
    t.run(async () => {
      if (f.size > 2000000 || !/[.](csv|xlsx)$/i.test(f.name)) throw Error('Choose CSV or XLSX under 2 MB.')
      const content = await new Promise((resolve, reject) => {
        const r = new FileReader()
        r.onprogress = (e) => set(Math.round((100 * e.loaded) / f.size))
        r.onload = () => resolve(r.result.split(',')[1])
        r.onerror = () => reject(Error('File read failed'))
        r.readAsDataURL(f)
      })
      const body = { kind: f.name.split('.').pop().toLowerCase(), content }
      store(body)
      preview(await post('/api/work/import', body))
    })
  }
  const current = batch || batches[0]
  return (
    <>
      <Panel
        title="Import employees"
        tools={
          <div className="row">
            {['csv', 'xlsx'].map((k) => (
              <button key={k} onClick={() => t.run(() => report(k, 'Template', [[]], '', '', true))}>
                {k.toUpperCase()} template
              </button>
            ))}
          </div>
        }
      >
        <p>
          Both templates include a fictional example row. Required columns include a unique EmployeeNumber
          and all 30 model inputs. Name and Attrition (Yes or No) are optional. Use fictional data only.
        </p>
        <details>
          <summary>Required columns and supported values</summary>
          {Object.entries(fields).map(([k, v]) => (
            <p key={k}>
              {k} ·{' '}
              {v.enum?.join(', ') ||
                'Whole number from ' + v.minimum + (v.maximum ? ' to ' + v.maximum : '')}
            </p>
          ))}
        </details>
        {!signed ? (
          <button className="primary" onClick={account}>
            Sign in to import and score employees
          </button>
        ) : (
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              read(e.dataTransfer.files[0])
            }}
          >
            <CloudUpload />
            Drop CSV or XLSX here · 2 MB / 2,000 rows
            <input
              type="file"
              disabled={t.busy}
              accept=".csv,.xlsx"
              onChange={(e) => read(e.target.files[0])}
            />
          </label>
        )}
        {t.busy && !job && (
          <div role="status">
            File read · {progress}% · Waiting for validation…
            <progress />
          </div>
        )}
        <ErrorText error={t.error} />
        {check && (
          <>
            <Stats
              items={[
                ['Total', check.total],
                ['Valid', check.valid],
                ['Invalid', check.issues.length],
                ['Duplicates', check.duplicates],
              ]}
            />
            <p>
              Missing required values · {check.empty} {check.missing.join(', ')}{' '}
              {check.repeated.length ? 'Repeated columns · ' + check.repeated.join(', ') : ''}
            </p>
            <details>
              <summary>Map columns · {check.mapped.filter((x) => !x).length} ignored</summary>
              <div className="grid fields">
                {check.headers.map((h, i) => (
                  <label key={h}>
                    {h}
                    <Pick
                      title="Ignore"
                      items={columns}
                      value={map[h] ?? check.mapped[i]}
                      set={(v) => assign({ ...map, [h]: v })}
                    />
                  </label>
                ))}
              </div>
            </details>
            <button
              disabled={t.busy}
              onClick={() =>
                t.run(async () => {
                  preview(await post('/api/work/import', { ...file, mapping: map }))
                })
              }
            >
              Revalidate mapping
            </button>
            <Table rows={check.preview} columns={check.headers.map((k, i) => [k, (r) => r[i]])} />
            {!!check.issues.length && (
              <>
                <Exports
                  title="Validation errors"
                  formats={['csv', 'xlsx']}
                  rows={[['Row', 'Problem'], ...check.issues.map((x) => [x.row, x.error])]}
                />
                <Table
                  rows={check.issues}
                  columns={[
                    ['Row', (x) => x.row],
                    ['Problem', (x) => x.error],
                  ]}
                />
              </>
            )}
            {job && (
              <div role="status">
                {job.completed} of {job.total} processed · Awaiting commit
                <progress max={job.total} value={job.completed} />
              </div>
            )}
            <button
              className="primary"
              disabled={
                t.busy ||
                !!(check.issues.length || check.missing.length || check.repeated.length) ||
                check.headers.some((h, i) => map[h] != null && map[h] !== check.mapped[i])
              }
              onClick={() =>
                t.run(async () => {
                  await processRows('import', { ...file, mapping: map, confirm: true }, check.total)
                  preview(null)
                  store(null)
                  await refresh(check.total + ' employees imported')
                })
              }
            >
              Confirm import
            </button>
          </>
        )}
      </Panel>
      {signed && (
        <>
          <Panel title="Import history">
            {imports.length ? (
              imports.map((r) => (
                <div className="line" key={r.id}>
                  {stamp(r.created)} · {r.kind.toUpperCase()} · {r.count} employees
                  <button onClick={() => select(r.ids)}>Select import</button>
                </div>
              ))
            ) : (
              <p>No imports yet.</p>
            )}
          </Panel>
          <Panel title="Bulk prediction">
            <div className="row">
              <button onClick={() => select(people.map((p) => p.id))}>Select all active</button>
              <Pick
                title="Select department"
                items={options(people, (p) => p.employee_data.Department)}
                value=""
                set={(d) => select(people.filter((p) => p.employee_data.Department === d).map((p) => p.id))}
              />
              <button onClick={() => select([])}>Clear selection</button>
            </div>
            <label className="inline">
              <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
              Save predictions to history
            </label>
            <button
              disabled={!ids.length || t.busy || ids.length > 2000}
              className="primary"
              onClick={() =>
                t.run(async () => {
                  const r = await processRows('batch', { ids, save }, ids.length)
                  result(r)
                  select([])
                  await refresh('Batch processed')
                })
              }
            >
              Predict selected ({ids.length})
            </button>
            {ids.length > 2000 && <p>Select at most 2,000 at a time.</p>}
            {job && (
              <div role="status">
                {job.completed} of {job.total} processed · Awaiting commit
                <progress max={job.total} value={job.completed} />
              </div>
            )}
          </Panel>
          {batches.length > 1 && (
            <Pick
              title="Recent batches"
              items={batches.map((b) => [b.id, stamp(b.created) + ' · ' + b.results.length + ' scores'])}
              value={current?.id || ''}
              set={(id) => result(batches.find((b) => b.id === id))}
            />
          )}
          {current && <Results key={current.id} batch={current} />}
          {people.length > 0 && <Directory source={people} chosen={ids} select={select} />}
        </>
      )}
    </>
  )
}
