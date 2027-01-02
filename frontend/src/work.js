import { changePoints, pdfRows, pretty, readable, reviewState } from './presentation'
export { pretty, today } from './presentation'
import { createContext, useContext, useState, useRef } from 'react'
import { api } from './api'
export const Context = createContext(null)
export const useWork = () => useContext(Context)
export const roles = ['Low', 'Medium', 'High']

export const label = (p) =>
  p?.number ? [p.name, '#' + p.number].filter(Boolean).join(' · ') : 'Manual input'
export const matches = (p, q) =>
  [p.number, p.id, p.name, p.employee_data.Department, p.employee_data.JobRole]
    .join(' ')
    .toLowerCase()
    .includes(q.trim().replace(/^#/, '').toLowerCase())

export const options = (a, key) => [...new Set(a.map(key).filter(Boolean))].sort()
export const pct = (n, d) => (d ? ((100 * n) / d).toFixed(1) + '%' : '—')
export function group(a, fn) {
  const m = new Map()
  for (const p of a) {
    const k = fn(p)
    if (!m.has(k)) m.set(k, [])
    m.get(k).push(p)
  }
  return [...m].sort(([a], [b]) => String(a).localeCompare(String(b), undefined, { numeric: true }))
}
export const post = (path, body, method = 'POST') =>
  api(path, { method, body: body ? JSON.stringify(body) : undefined })
export function useTask() {
  const [busy, set] = useState(false),
    [error, fail] = useState(''),
    guard = useRef(false)
  const work = useWork()
  async function run(fn) {
    if (guard.current) return
    guard.current = true
    set(true)
    fail('')
    try {
      await fn()
    } catch (e) {
      fail(e.message)
      work?.notify(e.message, true)
    } finally {
      guard.current = false
      set(false)
    }
  }
  return { run, busy, error }
}
export function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export async function report(kind, title, rows, filters = 'All records', summary = '', template = false) {
  const r = await post('/api/work/export', {
    kind,
    title,
    rows: kind === 'pdf' ? pdfRows(rows) : rows,
    filters,
    summary,
    template,
  })
  const blob = new Blob([Uint8Array.from(atob(r.content), (x) => x.charCodeAt(0))], {
    type: kind === 'pdf' ? 'application/pdf' : '',
  })
  const name = 'RetainAI-' + title.replaceAll(' ', '-') + '.' + kind
  download(blob, name)
  return { blob, name }
}
export const directoryRows = (a) => [
  ['Employee', 'Department', 'Job role', 'Model score (%)', 'Risk', 'Historical attrition'],
  ...a.map((p) => [
    p.number,
    p.employee_data.Department,
    p.employee_data.JobRole,
    p.attrition_probability ?? 'Unscored',
    p.risk_level || '—',
    p.actual || 'Unknown',
  ]),
]
export const scenarioRows = (a) => [
  [
    'Scenario',
    'Baseline (%)',
    'New (%)',
    'Change (pp)',
    'Original risk',
    'New risk',
    'Adjustments',
    'Saved',
  ],
  ...a.map((s) => [
    s.name,
    s.original.attrition_probability,
    s.simulated.attrition_probability,
    changePoints(s),
    s.original.risk_level,
    s.simulated.risk_level,
    Object.entries(s.changes)
      .map(([k, v]) => pretty(k) + ' ' + readable(k, v))
      .join(', ') || 'Unchanged',
    s.created || '—',
  ]),
]
export const historyRows = (a) => [
  ['Record', 'Date', 'Department', 'Role', 'Prediction', 'Probability (%)', 'Version'],
  ...a.map((r) => [
    r.id,
    r.created_at,
    r.department,
    r.job_role,
    r.prediction,
    r.attrition_probability ?? 'Unknown',
    r.model_version || 'Legacy',
  ]),
]
export const planRows = (a) => [
  ['Plan', 'Department', 'Priority', 'Status', 'Target', 'Follow-up', 'Actions', 'Review status'],
  ...a.map((p) => [
    p.id,
    p.department,
    p.priority,
    p.status,
    p.target_date || '—',
    p.follow_up || '—',
    p.action_items.length,
    reviewState(p) || '—',
  ]),
]
export function outcomeRows(outcomes, plans = []) {
  const byPlan = new Map(plans.map((p) => [p.id, p]))
  // Events arrive newest first. Preserve the original date on every historical event.
  return [
    [
      'Plan',
      'Department',
      'Intervention',
      'Follow-up',
      'Outcome',
      'Outcome date',
      'Cost',
      'Next review',
      'Review status',
    ],
    ...outcomes.map((o) => {
      const plan = byPlan.get(o.plan_id)
      byPlan.delete(o.plan_id)
      const state = plan && reviewState(plan)
      return [
        o.plan_id,
        o.department,
        o.intervention,
        o.follow_up || '—',
        o.outcome,
        o.outcome_date || '—',
        o.cost ?? '—',
        state ? plan.follow_up : '—',
        state || '—',
      ]
    }),
  ]
}
export const batchRows = (a) => [
  ['Employee', 'Department', 'Role', 'Score (%)', 'Risk', 'Prediction'],
  ...a.map((p) => [p.number, p.department, p.role, p.attrition_probability, p.risk_level, p.prediction]),
]
export const metrics = (x) => ({
  Accuracy: x.report.accuracy,
  Precision: x.report[1].precision,
  Recall: x.report[1].recall,
  'F1-score': x.report[1]['f1-score'],
  'ROC-AUC': x.auc,
  'Average precision': x.ap,
})
export const evaluationRows = (x) => [
  ['Held-out metric', 'Value'],
  ...Object.entries(metrics(x)),
  ['Threshold', x.threshold],
  ['Test rows', x.test],
  ['Version', x.version],
]
