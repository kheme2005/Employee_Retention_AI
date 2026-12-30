import { api } from './api'
import { useApiRead } from './useApi'
import ReadError from './ReadError'
import { usePlanRequest } from './usePlanRequest'
import { useMemo, useState } from 'react'
import './RetentionPlansPage.css'

const STATUS_OPTIONS = ['Pending', 'In Progress', 'Completed']

function formatDate(value) {
  if (!value) return 'No target date'
  const parsed = new Date(`${value}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function RetentionPlansPage() {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedEmployee, setSelectedEmployee] = useState('')
  const planRequest = usePlanRequest()
  const [actionSelection, setActionSelection] = useState(null)
  const [targetDate, setTargetDate] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(null)

  const params = new URLSearchParams({ search, status: statusFilter })
  const list = useApiRead(`/api/retention-plans?${params}`, 150)
  const plans = list.data?.plans || []
  const summary = list.data?.summary
  const roster = useApiRead('/api/risk-analytics')
  const employees = roster.data?.employees
  const profile = useApiRead(selectedEmployee ? `/api/insights/employee/${selectedEmployee}` : null)
  const insight = profile.data
  const selectedActions = actionSelection ?? (insight?.retention_recommendations || []).map(item => item.recommended_action)

  function loadEmployeeInsight(employeeNumber) {
    setSelectedEmployee(employeeNumber)
    setActionSelection(null)
    setError('')
  }

  async function createPlan(event) {
    event.preventDefault()
    if (saving || !insight) return
    if (!selectedEmployee) {
      setError('Please select an employee.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const data = await api('/api/retention-plans', {
        method: 'POST',
        body: planRequest.bodyFor({
          employee_number: Number(selectedEmployee),
          action_items: selectedActions,
          target_date: targetDate || null,
          notes
        })
      })
      planRequest.reset()
      setMessage(`Retention plan #${data.id} created successfully.`)
      setSelectedEmployee('')
      setTargetDate('')
      setNotes('')
      list.retry()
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
      await api(`/api/retention-plans/${planId}`, {
        method: 'PATCH',
        body: JSON.stringify(changes)
      })
      setMessage('Plan updated successfully.')
      setEditing(null)
      list.retry()
    } catch (err) {
      setError(err.message)
    }
  }

  async function deletePlan(planId) {
    if (!window.confirm('Delete this retention plan? This cannot be undone.')) return
    setError('')
    setMessage('')
    try {
      await api(`/api/retention-plans/${planId}`, { method: 'DELETE' })
      setMessage('Plan deleted.')
      list.retry()
    } catch (err) {
      setError(err.message)
    }
  }

  const employeeLabel = employee => {
    const id = employee.employee_number ?? employee.EmployeeNumber
    return `#${id} · ${employee.department || employee.Department || 'Department unavailable'} · ${employee.job_role || employee.JobRole || 'Role unavailable'}`
  }

  const selectedEmployeeRow = useMemo(
    () => employees?.find(item => String(item.employee_number ?? item.EmployeeNumber) === String(selectedEmployee)),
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
        <article className="retention-stat"><span>Total Plans</span><strong>{summary?.total ?? '--'}</strong><small>Saved plans</small></article>
        <article className="retention-stat"><span>Pending</span><strong>{summary?.pending ?? '--'}</strong><small>Awaiting action</small></article>
        <article className="retention-stat"><span>In Progress</span><strong>{summary?.in_progress ?? '--'}</strong><small>Currently active</small></article>
        <article className="retention-stat"><span>Completed</span><strong>{summary?.completed ?? '--'}</strong><small>Actions completed</small></article>
      </div>

      <div className="retention-layout">
        <section className="retention-panel retention-create">
          <div className="retention-panel-heading">
            <div><p className="retention-eyebrow">NEW ACTION PLAN</p><h2>Create a plan</h2></div>
            <span className="retention-step">01</span>
          </div>
          <form onSubmit={createPlan}>
            <label htmlFor="retention-employee">Select employee</label>
            <select id="retention-employee" disabled={saving || !employees} value={selectedEmployee} onChange={event => loadEmployeeInsight(event.target.value)}>
              <option value="">Choose Employee Number</option>
              {employees?.map((employee, index) => {
                const id = employee.employee_number ?? employee.EmployeeNumber
                return <option key={id ?? index} value={id}>{employeeLabel(employee)}</option>
              })}
            </select>
            <ReadError title="Unable to load employees" error={roster.error} retry={roster.retry} />
            <ReadError title="Unable to load employee insights" error={profile.error} retry={profile.retry} />
            {roster.loading && <p className="retention-muted">Loading employees...</p>}
            {profile.loading && <p className="retention-muted">Loading employee insights…</p>}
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
                          onChange={event => setActionSelection(
                            event.target.checked
                              ? [...selectedActions, item.recommended_action]
                              : selectedActions.filter(action => action !== item.recommended_action)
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
            <textarea id="retention-notes" maxLength={4000} rows="3" value={notes} onChange={event => setNotes(event.target.value)} placeholder="Add context, agreed support or follow-up details…" />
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
            <input value={search} onChange={event => setSearch(event.target.value)} aria-label="Search employee, source, department or role" placeholder="Search saved plans…" />
            <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              <option>All</option>
              {STATUS_OPTIONS.map(status => <option key={status}>{status}</option>)}
            </select>
          </div>
          <ReadError title="Unable to load plans" error={list.error} retry={list.retry} />
          {list.error ? null : list.loading ? <p className="retention-empty">Loading plans…</p> : plans.length === 0 ? (
            <div className="retention-empty"><span>✧</span><strong>No retention plans yet</strong><p>Create a plan using an employee's AI recommendations. Saved plans will appear here.</p></div>
          ) : (
            <div className="retention-plan-list">
              {plans.map(plan => (
                <article className="retention-plan-card" key={plan.id}>
                  <div className="retention-plan-top">
                    <div>
                      <strong>
                        {plan.source_type === 'Manual'
                          ? `Manual Employee · Plan #${plan.id}`
                          : `Employee #${plan.employee_number}`}
                      </strong>
                      <span>{plan.department} · {plan.job_role}</span>
                   </div>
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
                      <textarea rows="3" maxLength={4000} defaultValue={plan.notes || ''} onBlur={event => {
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
      <p className="retention-footer-note">Plans belong to the current workspace. Use fictional details only. Review every AI suggestion with a human before taking action.</p>
    </section>
  )
}

export default RetentionPlansPage
