import { api } from './api'
import { useApiRead } from './useApi'
import ReadError from './ReadError'
import { useMemo, useState } from 'react'
import './WhatIfSimulatorPage.css'

const editableFields = [
  {
    name: 'MonthlyIncome',
    label: 'Monthly Income',
    type: 'number',
    min: 0,
    step: 100,
    description: 'Monthly employee compensation',
  },
  {
    name: 'OverTime',
    label: 'Overtime',
    type: 'select',
    options: ['No', 'Yes'],
    description: 'Whether the employee works overtime',
  },
  {
    name: 'JobSatisfaction',
    label: 'Job Satisfaction',
    type: 'rating',
    description: 'Employee job satisfaction rating',
  },
  {
    name: 'WorkLifeBalance',
    label: 'Work-Life Balance',
    type: 'rating',
    description: 'Employee work-life balance rating',
  },
  {
    name: 'EnvironmentSatisfaction',
    label: 'Environment Satisfaction',
    type: 'rating',
    description: 'Satisfaction with the work environment',
  },
  {
    name: 'YearsSinceLastPromotion',
    label: 'Years Since Last Promotion',
    type: 'number',
    min: 0,
    step: 1,
    description: 'Time since the last promotion',
  },
  {
    name: 'TrainingTimesLastYear',
    label: 'Training Last Year',
    type: 'number',
    min: 0,
    step: 1,
    description: 'Number of training sessions',
  },
]

function ProbabilityBar({ probability, risk }) {
  return (
    <div className="sim-probability">
      <div className="sim-probability-heading">
        <span>Attrition probability</span>
        <strong>{Number(probability).toFixed(2)}%</strong>
      </div>

      <div className="sim-progress-track">
        <div
          className={`sim-progress-fill risk-${risk.toLowerCase()}`}
          style={{ width: `${Math.min(100, Math.max(0, probability))}%` }}
        />
      </div>
    </div>
  )
}

function WhatIfSimulatorPage({ status }) {
  const roster = useApiRead('/api/simulator/employees')
  const employees = roster.data?.employees
  const [search, setSearch] = useState('')
  const [selection, setSelection] = useState('')
  const selectedId = selection || String(employees?.[0]?.employee_number ?? '')
  const profile = useApiRead(selectedId ? `/api/simulator/employee/${selectedId}` : null)
  const employee = profile.data
  const loadingEmployee = profile.loading
  const [edits, setEdits] = useState({})
  const scenarioData = useMemo(() => ({ ...employee?.employee_data, ...edits }), [employee, edits])
  const [result, setResult] = useState(null)
  const [simulating, setSimulating] = useState(false)
  const [error, setError] = useState('')

  const filteredEmployees = useMemo(() => {
    const term = search.trim().toLowerCase()

    if (!employees) return []
    if (!term) return employees

    return employees.filter((item) =>
      [
        item.employee_number,
        item.department,
        item.job_role,
      ].some((value) => String(value).toLowerCase().includes(term))
    )
  }, [employees, search])

  const changedValues = useMemo(() => {
    if (!employee) return {}

    const changes = {}

    editableFields.forEach((field) => {
      if (
        scenarioData[field.name] !== employee.employee_data[field.name]
      ) {
        changes[field.name] = scenarioData[field.name]
      }
    })

    return changes
  }, [employee, scenarioData])

  const handleFieldChange = (name, value, type) => {
    setEdits((previous) => ({
      ...previous,
      [name]: type === 'number' && value !== '' ? Number(value) : value,
    }))

    setResult(null)
    setError('')
  }

  const handleReset = () => {
    setEdits({})
    setResult(null)
    setError('')
  }

  const handleSimulation = async () => {
    if (!employee) return

    try {
      setSimulating(true)
      setError('')
      setResult(null)

      const data = await api('/api/simulator/run', {
        method: 'POST',
        body: JSON.stringify({
          employee_number: Number(selectedId),
          changes: changedValues,
        }),
      })

      setResult(data)
    } catch (err) {
      setError(err.message || 'Unable to run the simulation.')
    } finally {
      setSimulating(false)
    }
  }

  if (roster.error) return <ReadError title="Unable to load employees" error={roster.error} retry={roster.retry} />

  if (roster.loading) {
    return (
      <div className="panel simulator-loading">
        Loading employees for the simulator...
      </div>
    )
  }

  return (
    <div className="whatif-page">
      <div className="analytics-intro">
        <div>
          <p className="eyebrow">SCENARIO ANALYSIS</p>
          <h2>What-if Simulator</h2>
          <p>
            Explore how different employee information scenarios change
            the model's attrition estimate.
          </p>
        </div>

        <div className="sim-status">
          <span className="sim-status-dot" />
          {status === 'Online' ? 'MODEL CONNECTED' : status.toUpperCase()}
        </div>
      </div>

      {error && (
        <div className="panel sim-error">
          <strong>Simulator Error</strong>
          <p>{error}</p>
        </div>
      )}

      <section className="panel sim-employee-panel">
        <div className="sim-section-heading">
          <div>
            <p className="eyebrow">STEP 01</p>
            <h3>Select an Employee</h3>
            <p>Choose an employee from the existing benchmark dataset.</p>
          </div>
          <span className="sim-count">
            {employees.length.toLocaleString()} employees
          </span>
        </div>

        <div className="sim-employee-controls">
          <div className="sim-control">
            <label htmlFor="sim-search">Search employees</label>
            <input
              id="sim-search"
              type="text"
              placeholder="Search by ID, department or job role..."
              disabled={simulating}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="sim-control">
            <label htmlFor="sim-employee">Employee</label>
            <select
              id="sim-employee"
              value={selectedId}
              disabled={simulating}
              onChange={(e) => { setSelection(e.target.value); handleReset() }}
            >
              {employee && !filteredEmployees.some(item => String(item.employee_number) === selectedId) && (
                <option value={selectedId}>Current employee #{selectedId}</option>
              )}
              {filteredEmployees.map((item) => (
                <option
                  key={item.employee_number}
                  value={item.employee_number}
                >
                  #{item.employee_number} — {item.department} — {item.job_role}
                </option>
              ))}
            </select>
            {filteredEmployees.length === 0 && (
              <small>No matching employees found.</small>
            )}
          </div>
        </div>

        <ReadError title="Unable to load employee details" error={profile.error} retry={profile.retry} />
        {loadingEmployee && (
          <p className="sim-loading-note">Loading employee information...</p>
        )}

        {employee && (
          <div className="sim-employee-summary">
            <div>
              <span>Employee ID</span>
              <strong>#{employee.employee_number}</strong>
            </div>
            <div>
              <span>Department</span>
              <strong>{employee.department}</strong>
            </div>
            <div>
              <span>Job Role</span>
              <strong>{employee.job_role}</strong>
            </div>
            <div>
              <span>Age</span>
              <strong>{employee.age} years</strong>
            </div>
          </div>
        )}
      </section>

      {employee && !loadingEmployee && (
        <>
          <section className="panel sim-edit-panel">
            <div className="sim-section-heading">
              <div>
                <p className="eyebrow">STEP 02</p>
                <h3>Adjust Scenario Values</h3>
                <p>
                  Change the values below to explore a hypothetical scenario.
                </p>
              </div>

              <button
                type="button"
                className="sim-reset-button"
                disabled={simulating}
                onClick={handleReset}
              >
                ↺ Reset Values
              </button>
            </div>

            <div className="sim-edit-grid">
              {editableFields.map((field) => (
                <div className="sim-edit-field" key={field.name}>
                  <label htmlFor={`sim-${field.name}`}>
                    {field.label}
                  </label>

                  {field.type === 'select' ? (
                    <select
                      disabled={simulating}
                      id={`sim-${field.name}`}
                      value={scenarioData[field.name] ?? ''}
                      onChange={(e) =>
                        handleFieldChange(field.name, e.target.value, field.type)
                      }
                    >
                      {field.options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'rating' ? (
                    <select
                      disabled={simulating}
                      id={`sim-${field.name}`}
                      value={scenarioData[field.name] ?? ''}
                      onChange={(e) =>
                        handleFieldChange(
                          field.name,
                          Number(e.target.value),
                          'number'
                        )
                      }
                    >
                      {[1, 2, 3, 4].map((rating) => (
                        <option key={rating} value={rating}>
                          {rating} — {
                            ['Low', 'Medium', 'High', 'Very High'][rating - 1]
                          }
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      disabled={simulating}
                      id={`sim-${field.name}`}
                      type="number"
                      min={field.min}
                      step={field.step}
                      value={scenarioData[field.name] ?? ''}
                      onChange={(e) =>
                        handleFieldChange(field.name, e.target.value, field.type)
                      }
                    />
                  )}

                  <small>{field.description}</small>

                  {changedValues[field.name] !== undefined && (
                    <span className="sim-changed-label">
                      Modified
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="sim-action-row">
              <span>
                {Object.keys(changedValues).length} value(s) changed
              </span>
              <button
                type="button"
                className="sim-run-button"
                onClick={handleSimulation}
                disabled={simulating || loadingEmployee}
              >
                {simulating ? 'Running Simulation...' : 'Run What-if Simulation →'}
              </button>
            </div>
          </section>

          <section className="sim-results-section">
            <div className="sim-section-heading">
              <div>
                <p className="eyebrow">STEP 03</p>
                <h3>Scenario Comparison</h3>
                <p>Compare the original model estimate with your scenario.</p>
              </div>
            </div>

            <div className="sim-results-grid">
              <div className="panel sim-result-card">
                <span className="sim-result-label">ORIGINAL SCENARIO</span>
                <h3>Current Employee Data</h3>
                <ProbabilityBar
                  probability={employee.original_probability}
                  risk={employee.original_risk_level}
                />
                <div className="sim-result-footer">
                  <span>Prediction</span>
                  <strong>{employee.original_prediction}</strong>
                </div>
                <div className="sim-result-footer">
                  <span>Risk Level</span>
                  <strong className={`risk-text-${employee.original_risk_level.toLowerCase()}`}>
                    {employee.original_risk_level}
                  </strong>
                </div>
              </div>

              <div className="panel sim-result-card">
                <span className="sim-result-label">SIMULATED SCENARIO</span>
                <h3>Adjusted Employee Data</h3>

                {result ? (
                  <>
                    <ProbabilityBar
                      probability={result.simulated_probability}
                      risk={result.simulated_risk_level}
                    />
                    <div className="sim-result-footer">
                      <span>Prediction</span>
                      <strong>{result.simulated_prediction}</strong>
                    </div>
                    <div className="sim-result-footer">
                      <span>Risk Level</span>
                      <strong className={`risk-text-${result.simulated_risk_level.toLowerCase()}`}>
                        {result.simulated_risk_level}
                      </strong>
                    </div>
                  </>
                ) : (
                  <div className="sim-empty-result">
                    <span>—</span>
                    <p>Adjust values and run the simulation to see the result.</p>
                  </div>
                )}
              </div>
            </div>

            {result && (
              <div className="panel sim-comparison-panel">
                <p className="eyebrow">SIMULATION RESULT</p>
                <h3>Probability Change</h3>

                <div className="sim-delta">
                  <strong className={
                    result.probability_change < 0
                      ? 'sim-delta-down'
                      : result.probability_change > 0
                        ? 'sim-delta-up'
                        : ''
                  }>
                    {result.probability_change > 0 ? '+' : ''}
                    {result.probability_change.toFixed(2)} percentage points
                  </strong>
                  <span>
                    {result.probability_change < 0
                      ? 'Lower estimated attrition probability'
                      : result.probability_change > 0
                        ? 'Higher estimated attrition probability'
                        : 'No change in estimated attrition probability'}
                  </span>
                </div>

                <div className="sim-change-list">
                  <h4>Values Changed</h4>

                  {result.changed_fields.length > 0 ? (
                    result.changed_fields.map((change) => (
                      <div className="sim-change-row" key={change.field}>
                        <strong>{editableFields.find(
                          (field) => field.name === change.field
                        )?.label || change.field}</strong>
                        <span>{String(change.original)}</span>
                        <span>→</span>
                        <span>{String(change.simulated)}</span>
                      </div>
                    ))
                  ) : (
                    <p>No values were changed from the original employee data.</p>
                  )}
                </div>

                <p className="sim-disclaimer">{result.message}</p>
              </div>
            )}
          </section>
        </>
      )}

      <p className="analytics-disclaimer sim-footer-note">
        Scenario estimates are generated by the existing Logistic Regression
        model. They are hypothetical, may not reflect real-world outcomes,
        and should not be used alone to make employment decisions.
        Simulations are not saved to Prediction History.
      </p>
    </div>
  )
}

export default WhatIfSimulatorPage
