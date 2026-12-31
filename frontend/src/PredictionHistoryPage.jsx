import { dayKey, stamp, zone } from './presentation'
import { useState } from 'react'
import { useWork, roles, options, label, historyRows, post } from './work'
import { useApiRead } from './useApi'
import { Panel, Pick, Table, Exports, Badge, Confirm, Modal, Loading, ErrorText } from './Kit'
import { Snapshot } from './Fields'
export default function PredictionHistoryPage() {
  const { all, fields, go, create, refresh, target } = useWork(),
    history = useApiRead('/api/history')
  const [f, set] = useState({}),
    [detail, view] = useState(null),
    [selected, pick] = useState([]),
    [person, clear] = useState(target)
  const rows = history.data?.records || []
  const directory = new Map(all.map((p) => [p.id, p]))
  const who = (r) => directory.get(r.person_id || 'demo-' + r.benchmark_number)
  const source = (r) =>
    r.batch_id
      ? 'Bulk'
      : r.person_id
        ? 'Private'
        : r.benchmark_number
          ? 'Dataset'
          : r.model_version
            ? 'Manual'
            : 'Legacy'
  const risk = (r) => r.risk_category?.replace(' Risk', '')
  const filtered = rows.filter(
    (r) =>
      (!person || who(r)?.id === person.id) &&
      (!f.from || dayKey(r.created_at) >= f.from) &&
      (!f.to || (dayKey(r.created_at) && dayKey(r.created_at) <= f.to)) &&
      (!f.source || source(r) === f.source) &&
      (!f.risk || risk(r) === f.risk) &&
      (!f.prediction || r.prediction === f.prediction) &&
      (!f.department || r.department === f.department) &&
      [r.id, label(who(r)), r.department, r.job_role]
        .join(' ')
        .toLowerCase()
        .includes(f.q?.toLowerCase() || ''),
  )
  const ids = filtered.filter((r) => selected.includes(r.id)).map((r) => r.id)
  function change(k, v) {
    set({ ...f, [k]: v })
    pick([])
  }
  async function remove(list) {
    if (list) await post('/api/work/remove-history', { ids: list })
    else await post('/api/history', null, 'DELETE')
    view(null)
    pick([])
    history.retry()
    refresh('History updated')
  }
  function snapshot(r) {
    const p = who(r)
    return p && !p.archived && Object.keys(fields).every((k) => p.employee_data[k] === r.employee_data[k])
      ? p
      : { employee_data: r.employee_data }
  }
  return (
    <Panel
      className="history-page"
      title="Saved predictions"
      tools={
        <Exports title="Prediction history" rows={historyRows(filtered)} filters={JSON.stringify(f)} />
      }
    >
      <small>Inclusive dates · {zone()}</small>
      <div className="row filters">
        <input
          aria-label="Search records"
          placeholder="Search records"
          value={f.q || ''}
          onChange={(e) => change('q', e.target.value)}
        />
        {Object.entries({
          department: options(rows, (r) => r.department),
          risk: roles,
          source: ['Manual', 'Dataset', 'Bulk', 'Private', 'Legacy'],
          prediction: ['Likely to Stay', 'Likely to Leave'],
        }).map(([k, items]) => (
          <Pick
            key={k}
            title={
              {
                department: 'All departments',
                risk: 'All risk levels',
                source: 'All sources',
                prediction: 'All predictions',
              }[k]
            }
            items={items}
            value={f[k] || ''}
            set={(v) => change(k, v)}
          />
        ))}
        {['from', 'to'].map((k) => (
          <label key={k}>
            {k === 'from' ? 'Saved from' : 'Saved through'}
            <input type="date" value={f[k] || ''} onChange={(e) => change(k, e.target.value)} />
          </label>
        ))}
        <button
          onClick={() => {
            set({})
            clear(null)
            pick([])
          }}
        >
          Reset filters
        </button>
      </div>
      {person && <p>Showing {label(person)}</p>}
      <ErrorText {...history} />
      {history.loading && <Loading />}
      {history.data && (
        <>
          <div className="row">
            <button onClick={() => pick(filtered.slice(0, 1000).map((r) => r.id))}>
              Select up to 1,000
            </button>
            <Confirm
              disabled={!ids.length}
              title={'Delete ' + ids.length + ' selected predictions?'}
              action={() => remove(ids)}
            >
              Delete selected ({ids.length})
            </Confirm>
            <Confirm
              disabled={!rows.length}
              title="Clear all workspace predictions including hidden records?"
              action={() => remove()}
            >
              Clear all
            </Confirm>
          </div>
          <Table
            rows={filtered}
            className="history-table"
            empty={<span className="history-empty">No saved predictions match this view.</span>}
            columns={[
              [
                'Pick',
                (r) => (
                  <input
                    type="checkbox"
                    aria-label={'Record ' + r.id}
                    checked={selected.includes(r.id)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...selected, r.id] : selected.filter((n) => n !== r.id))
                    }
                  />
                ),
              ],
              ['Record', (r) => <button onClick={() => view(r)}>#{r.id} Details</button>, (r) => r.id],
              ['Date', (r) => stamp(r.created_at), (r) => r.created_at],
              ['Employee', (r) => (who(r) ? label(who(r)) : source(r))],
              ['Department', (r) => r.department, (r) => r.department],
              ['Prediction', (r) => r.prediction],
              ['Risk', (r) => <Badge value={risk(r)} />],
              [
                'Score',
                (r) => (r.attrition_probability == null ? '—' : r.attrition_probability + '%'),
                (r) => r.attrition_probability,
              ],
            ]}
          />
        </>
      )}
      {detail && (
        <Modal drawer title={'Prediction #' + detail.id} close={() => view(null)}>
          <p>
            {source(detail)} · {detail.model_version || 'Version unavailable'} ·{' '}
            {detail.attrition_probability ?? 'Unavailable'}{' '}
            {detail.attrition_probability != null ? '%' : ''}
          </p>
          <p>
            {detail.medium_threshold == null
              ? 'Legacy record · Medium threshold unavailable'
              : 'Saved thresholds · Medium ' +
                detail.medium_threshold +
                '% · High ' +
                detail.threshold +
                '%'}
          </p>
          <Exports title="Prediction summary" rows={historyRows([detail])} />
          {Object.keys(fields).every((k) => detail.employee_data?.[k] != null) ? (
            <>
              <div className="row">
                <button onClick={() => go('What-If Simulator', snapshot(detail))}>Open simulator</button>
                <button onClick={() => go('Model Insights', snapshot(detail))}>Explain</button>
                <button
                  onClick={() => {
                    create(snapshot(detail))
                    view(null)
                  }}
                >
                  Create plan
                </button>
              </div>
              <Snapshot data={detail.employee_data} />
            </>
          ) : (
            <p>Original input snapshot unavailable.</p>
          )}
          <Confirm title="Delete this prediction?" action={() => remove([detail.id])}>
            Delete record
          </Confirm>
        </Modal>
      )}
    </Panel>
  )
}
