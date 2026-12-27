import { useCallback, useEffect, useMemo, useState } from 'react'
import './RetentionPlansPage.css'

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
const STATUS_OPTIONS = ['Pending', 'In Progress', 'Completed']

function formatDate(value) {
  if (!value) return 'No target date'
  const parsed = new Date(`${value}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function RetentionPlansPage() {
  const [plans, setPlans] = useState([])
  const [employees, setEmployees] = useState([])
  const [summary, setSummary] = useState({ total: 0, pending: 0, in_progress: 0, completed: 0 })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedEmployee, setSelectedEmployee] = useState('')
  const [insight, setInsight] = useState(null)
  const [selectedActions, setSelectedActions] = useState([])
  const [targetDate, setTargetDate] = useState('')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [employeeLoading, setEmployeeLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(null)

  const loadPlans = useCallback(async () => {
    try {
      const params = new URLSearchParams({ search, status: statusFilter })
      const response = await fetch(`${API_BASE_URL}/api/retention-plans?${params}`)
      if (!response.ok) throw new Error('Could not load retention plans.')
      const data = await response.json()
      setPlans(data.plans || [])
      setSummary(data.summary || { total: 0, pending: 0, in_progress: 0, completed: 0 })
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter])

  useEffect(() => {
    loadPlans()
  }, [loadPlans])

  useEffect(() => {
    let active = true
    fetch(`${API_BASE_URL}/api/risk-analytics`)
      .then(response => {
        if (!response.ok) throw new Error('Could not load employees.')
        return response.json()
      })
      .then(data => {
        if (!active) return
        setEmployees(data.employees || data.records || [])
      })
      .catch(err => {
        if (active) setError(err.message)
      })
    return () => { active = false }
  }, [])

  async function loadEmployeeInsight(employeeNumber) {
    setSelectedEmployee(employeeNumber)
    setInsight(null)
    setSelectedActions([])
    setError('')
    if (!employeeNumber) return
    setEmployeeLoading(true)
    try {
      const response = await fetch(`${API_BASE_URL}/api/insights/employee/${employeeNumber}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not load AI recommendations.')
      setInsight(data)
      setSelectedActions((data.retention_recommendations || []).map(item => item.recommended_action))
    } catch (err) {
      setError(err.message)
    } finally {
      setEmployeeLoading(false)
    }
  }

  async function createPlan(event) {
    event.preventDefault()
    if (!selectedEmployee) {
      setError('Please select an employee.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch(`${API_BASE_URL}/api/retention-plans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_number: Number(selectedEmployee),
          action_items: selectedActions,
          target_date: targetDate || null,
          notes
        })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not create the plan.')
      setMessage('Retention plan created successfully.')
      setSelectedEmployee('')
      setInsight(null)
      setSelectedActions([])
      setTargetDate('')
      setNotes('')
      await loadPlans()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function updatePlan(planId, changes) {
    setError('')
    setMessage('')
    try {
      const response = await fetch(`${API_BASE_URL}/api/retention-plans/${planId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes)
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not update the plan.')
      setMessage('Plan updated successfully.')
      setEditing(null)
      await loadPlans()
    } catch (err) {
      setError(err.message)
    }
  }

  async function deletePlan(planId) {
    if (!window.confirm('Delete this retention plan? This cannot be undone.')) return
    try {
      const response = await fetch(`${API_BASE_URL}/api/retention-plans/${planId}`, { method: 'DELETE' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not delete the plan.')
      setMessage('Plan deleted.')
      await loadPlans()
    } catch (err) {
      setError(err.message)
    }
  }

  const employeeLabel = employee => {
    const id = employee.employee_number ?? employee.EmployeeNumber
    return `#${id} · ${employee.department || employee.Department || 'Department unavailable'} · ${employee.job_role || employee.JobRole || 'Role unavailable'}`
  }

  const selectedEmployeeRow = useMemo(
    () => employees.find(item => String(item.employee_number ?? item.EmployeeNumber) === String(selectedEmployee)),
    [employees, selectedEmployee]
  )

  return (
    <section className="retention-page">
      <div className="retention-heading">
        <div>
          <p className="retention-eyebrow">EMPLOYEE EXPERIENCE · ACTION TRACKING</p>
          <h1>Retention Plans</h1>
          <p className="retention-subtitle">Turn AI-generated insights into practical, trackable employee support plans.</p>
        </div>
        <div className="retention-heading-mark">✧</div>
      </div>

      {error && <div className="retention-alert error">{error}</div>}
      {message && <div className="retention-alert success">{message}</div>}

      <div className="retention-stat-grid">
        <article className="retention-stat"><span>Total Plans</span><strong>{summary.total}</strong><small>Saved plans</small></article>
        <article className="retention-stat"><span>Pending</span><strong>{summary.pending}</strong><small>Awaiting action</small></article>
        <article className="retention-stat"><span>In Progress</span><strong>{summary.in_progress}</strong><small>Currently active</small></article>
        <article className="retention-stat"><span>Completed</span><strong>{summary.completed}</strong><small>Actions completed</small></article>
      </div>

      <div className="retention-layout">
        <section className="retention-panel retention-create">
          <div className="retention-panel-heading">
            <div><p className="retention-eyebrow">NEW ACTION PLAN</p><h2>Create a plan</h2></div>
            <span className="retention-step">01</span>
          </div>
          <form onSubmit={createPlan}>
            <label htmlFor="retention-employee">Select employee</label>
            <select id="retention-employee" value={selectedEmployee} onChange={event => loadEmployeeInsight(event.target.value)}>
              <option value="">Choose Employee Number</option>
              {employees.map((employee, index) => {
                const id = employee.employee_number ?? employee.EmployeeNumber
                return <option key={id ?? index} value={id}>{employeeLabel(employee)}</option>
              })}
            </select>
            {employeeLoading && <p className="retention-muted">Loading employee insights…</p>}
            {selectedEmployeeRow && (
              <div className="retention-employee-chip">
                <strong>Employee #{selectedEmployee}</strong>
                <span>{selectedEmployeeRow.department || selectedEmployeeRow.Department || 'Department'} · {selectedEmployeeRow.job_role || selectedEmployeeRow.JobRole || 'Role'}</span>
              </div>
            )}
            {insight && (
              <div className="retention-ai-box">
                <div className="retention-ai-heading"><span>AI RISK ASSESSMENT</span><strong>{insight.risk_level || '—'} Risk</strong></div>
                <div className="retention-risk-track"><span style={{ width: `${Math.max(0, Math.min(100, Number(insight.attrition_probability || 0)))}%` }} /></div>
                <p>{(Number(insight.attrition_probability || 0)).toFixed(1)}% estimated attrition probability</p>
                <div className="retention-recommendations">
                  <strong>Recommended actions</strong>
                  {(insight.retention_recommendations || []).length === 0
                    ? <p className="retention-muted">No rule-based recommendations were generated for this employee.</p>
                    : insight.retention_recommendations.map((item, index) => (
                      <label className="retention-action" key={`${item.feature}-${index}`}>
                        <input
                          type="checkbox"
                          checked={selectedActions.includes(item.recommended_action)}
                          onChange={event => setSelectedActions(current =>
                            event.target.checked
                              ? [...current, item.recommended_action]
                              : current.filter(action => action !== item.recommended_action)
                          )}
                        />
                        <span><b>{item.priority} priority · {item.feature}</b><small>{item.recommended_action}</small></span>
                      </label>
                    ))}
                </div>
                <p className="retention-disclaimer">AI suggestions are advisory, explain model behaviour rather than causation, and should be reviewed by HR.</p>
              </div>
            )}
            <label htmlFor="retention-date">Target review date</label>
            <input id="retention-date" type="date" value={targetDate} onChange={event => setTargetDate(event.target.value)} />
            <label htmlFor="retention-notes">HR notes</label>
            <textarea id="retention-notes" rows="3" value={notes} onChange={event => setNotes(event.target.value)} placeholder="Add context, agreed support or follow-up details…" />
            <button className="retention-primary" type="submit" disabled={saving || !insight}>
              {saving ? 'Saving plan…' : 'Create Retention Plan'}
            </button>
          </form>
        </section>

        <section className="retention-panel retention-list-panel">
          <div className="retention-panel-heading">
            <div><p className="retention-eyebrow">HR WORKSPACE</p><h2>Saved plans</h2></div>
            <span className="retention-step">02</span>
          </div>
          <div className="retention-filters">
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search employee, department or role…" />
            <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              <option>All</option>
              {STATUS_OPTIONS.map(status => <option key={status}>{status}</option>)}
            </select>
          </div>
          {loading ? <p className="retention-empty">Loading plans…</p> : plans.length === 0 ? (
            <div className="retention-empty"><span>✧</span><strong>No retention plans yet</strong><p>Create a plan using an employee's AI recommendations. Saved plans will appear here.</p></div>
          ) : (
            <div className="retention-plan-list">
              {plans.map(plan => (
                <article className="retention-plan-card" key={plan.id}>
                  <div className="retention-plan-top">
                    <div><strong>Employee #{plan.employee_number}</strong><span>{plan.department} · {plan.job_role}</span></div>
                    <span className={`retention-status ${plan.status.toLowerCase().replace(' ', '-')}`}>{plan.status}</span>
                  </div>
                  <div className="retention-plan-meta">
                    <span>{plan.risk_level || 'Unknown'} risk</span>
                    <span>{Number(plan.attrition_probability || 0).toFixed(1)}% probability</span>
                    <span>Due: {formatDate(plan.target_date)}</span>
                  </div>
                  <div className="retention-plan-actions">
                    <span>{(plan.action_items || []).length} action(s)</span>
                    <button type="button" onClick={() => setEditing(editing === plan.id ? null : plan.id)}>{editing === plan.id ? 'Close' : 'Manage'}</button>
                    <button type="button" className="retention-delete" onClick={() => deletePlan(plan.id)}>Delete</button>
                  </div>
                  {editing === plan.id && (
                    <div className="retention-edit">
                      <label>Status</label>
                      <select value={plan.status} onChange={event => updatePlan(plan.id, { status: event.target.value })}>
                        {STATUS_OPTIONS.map(status => <option key={status}>{status}</option>)}
                      </select>
                      <label>Target date</label>
                      <input type="date" value={plan.target_date || ''} onChange={event => updatePlan(plan.id, { target_date: event.target.value || null })} />
                      <label>HR notes</label>
                      <textarea rows="3" defaultValue={plan.notes || ''} onBlur={event => {
                        if (event.target.value !== (plan.notes || '')) updatePlan(plan.id, { notes: event.target.value })
                      }} />
                      <div className="retention-saved-actions">
                        {(plan.action_items || []).map((action, index) => (
                          <div key={index}><b>{action.priority} · {action.feature}</b><p>{action.recommended_action}</p></div>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
      <p className="retention-footer-note">Retention plans are internal decision-support records. AI risk estimates are not certainty and should not be used as the sole basis for employment decisions.</p>
    </section>
  )
}

export default RetentionPlansPage
