import { api, currentSession } from './api'
import { useConnection } from './useApi'
import { usePlanRequest } from './usePlanRequest'
import { Component, lazy, Suspense, useEffect, useState } from 'react'
import WorkspaceDialog from './WorkspaceDialog'
import './App.css'

const PredictionHistoryPage = lazy(() => import('./PredictionHistoryPage'))
const RiskAnalyticsPage = lazy(() => import('./RiskAnalyticsPage'))
const ModelInsightsPage = lazy(() => import('./ModelInsightsPage'))
const RetentionPlansPage = lazy(() => import('./RetentionPlansPage'))
const WhatIfSimulatorPage = lazy(() => import('./WhatIfSimulatorPage'))
const EmployeeAnalyticsPage = lazy(() => import('./EmployeeAnalyticsPage'))

function PredictionsPage({ onOpenRetentionPlans }) {
  const [formData, setFormData] = useState({})
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const planRequest = usePlanRequest()
  const [selectedActions, setSelectedActions] = useState([])
  const [targetDate, setTargetDate] = useState('')
  const [notes, setNotes] = useState('')
  const [historyWarning, setHistoryWarning] = useState('')
  const [savingPlan, setSavingPlan] = useState(false)
  const [planCreated, setPlanCreated] = useState(false)
  const [planMessage, setPlanMessage] = useState('')

  const sampleEmployee = {
    Age: 41,
    BusinessTravel: 'Travel_Rarely',
    DailyRate: 1102,
    Department: 'Sales',
    DistanceFromHome: 1,
    Education: 2,
    EducationField: 'Life Sciences',
    EnvironmentSatisfaction: 2,
    Gender: 'Female',
    HourlyRate: 94,
    JobInvolvement: 3,
    JobLevel: 2,
    JobRole: 'Sales Executive',
    JobSatisfaction: 4,
    MaritalStatus: 'Single',
    MonthlyIncome: 5993,
    MonthlyRate: 19479,
    NumCompaniesWorked: 8,
    OverTime: 'Yes',
    PercentSalaryHike: 11,
    PerformanceRating: 3,
    RelationshipSatisfaction: 1,
    StockOptionLevel: 0,
    TotalWorkingYears: 8,
    TrainingTimesLastYear: 0,
    WorkLifeBalance: 1,
    YearsAtCompany: 6,
    YearsInCurrentRole: 4,
    YearsSinceLastPromotion: 0,
    YearsWithCurrManager: 5,
  }

  const resetPlanFields = () => {
    planRequest.reset()
    setSelectedActions([])
    setTargetDate('')
    setNotes('')
    setPlanCreated(false)
    setPlanMessage('')
  }

  const handleLoadSample = () => {
    setFormData(sampleEmployee)
    setResult(null)
    setError('')
    resetPlanFields()
  }

  const handleClearForm = () => {
    setFormData({})
    setResult(null)
    setError('')
    resetPlanFields()
  }

  const handleChange = (e) => {
    const { name, value, type } = e.target

    setFormData((previousData) => ({
      ...previousData,
      [name]: type === 'number' && value !== '' ? Number(value) : value,
    }))

    setError('')
    setResult(null)
    resetPlanFields()
  }

  const handlePredict = async (e) => {
    e.preventDefault()
    if (loading || savingPlan) return
    const workspace = currentSession()
    setLoading(true)
    setError('')
    setResult(null)
    resetPlanFields()
    setHistoryWarning('')

    try {
      const data = await api('/api/predict', {
        method: 'POST',
        body: JSON.stringify(formData),
      })
      if (workspace !== currentSession()) return
      setResult({ ...data, pending: true })

      // Show the score immediately. A slow history save must not delay SHAP.
      const history = api('/api/history', {
        method: 'POST',
        body: JSON.stringify({
          employee_data: formData,
          prediction: data.prediction,
          attrition_probability: data.attrition_probability,
          threshold: data.threshold,
        }),
      }).catch(() => {
        setHistoryWarning('Prediction succeeded. History save could not be confirmed. Check Prediction History before submitting again.')
      })

      await Promise.all([history, loadRecommendations(data)])
    } catch (err) {
      setError(err.message || 'Unable to connect to the prediction server.')
    } finally {
      setLoading(false)
    }
  }

  // Retrying explanations only reads the existing prediction's inputs.
  const loadRecommendations = async (prediction) => {
    try {
      const insights = await api('/api/insights/manual', {
        method: 'POST',
        body: JSON.stringify({ employee_data: formData }),
      })
      setResult({ ...prediction, ...insights, pending: false, insight_error: '' })
      setSelectedActions((insights.retention_recommendations || []).map(item => item.recommended_action))
    } catch (err) {
      setResult({ ...prediction, pending: false, insight_error: err.message })
    }
  }

  const retryRecommendations = async () => {
    setLoading(true)
    setResult({ ...result, pending: true })
    try {
      await loadRecommendations(result)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateRetentionPlan = async () => {
    if (!result || result.insight_error || savingPlan || planCreated) return

    setSavingPlan(true)
    setError('')
    setPlanMessage('')

    try {
      const data = await api('/api/retention-plans/manual', {
        method: 'POST',
        body: planRequest.bodyFor({
          employee_data: formData,
          action_items: selectedActions,
          target_date: targetDate || null,
          notes,
        }),
      })
      setPlanCreated(true)
      setPlanMessage(`Retention plan #${data.id} saved successfully.`)

    } catch (err) {
      setError(err.message)
    } finally {
      setSavingPlan(false)
    }
  }

  return (
    <div className="prediction-page">
      <div className="analytics-intro">
        <div>
          <p className="eyebrow">AI POWERED WORKFORCE INTELLIGENCE</p>
          <h2>Employee Attrition Prediction</h2>
          <p>Use fictional inputs only. Predictions are saved to your current workspace.</p>
        </div>
      </div>

      <form onSubmit={handlePredict}>
        <fieldset disabled={loading || savingPlan} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <div className="panel prediction-form">
          <div className="prediction-form-heading">
            <div>
              <h3>Employee Information</h3>
              <p>Complete all 30 fields. The system calculates the four engineered features automatically.</p>
            </div>
            <div className="prediction-form-actions">
              <button type="button" className="sample-fill-button" onClick={handleLoadSample}>
                Load Sample Employee
              </button>
              <button type="button" className="clear-form-button" onClick={handleClearForm}>
                Clear Form
              </button>
            </div>
          </div>

          <p className="sample-data-note">Loads example benchmark values for testing. You can edit any field before predicting.</p>

          <h3 className="prediction-section-title">Personal and Job Details</h3>
          <div className="prediction-fields">
            <div className="form-group">
              <label>Age</label>
              <input type="number" name="Age" min="18" max="60" value={formData.Age ?? ''} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label>Gender</label>
              <select name="Gender" value={formData.Gender || ''} onChange={handleChange} required>
                <option value="">Select Gender</option><option value="Male">Male</option><option value="Female">Female</option>
              </select>
            </div>
            <div className="form-group">
              <label>Marital Status</label>
              <select name="MaritalStatus" value={formData.MaritalStatus || ''} onChange={handleChange} required>
                <option value="">Select Status</option><option value="Single">Single</option><option value="Married">Married</option><option value="Divorced">Divorced</option>
              </select>
            </div>
            <div className="form-group">
              <label>Department</label>
              <select name="Department" value={formData.Department || ''} onChange={handleChange} required>
                <option value="">Select Department</option><option value="Human Resources">Human Resources</option><option value="Research & Development">Research &amp; Development</option><option value="Sales">Sales</option>
              </select>
            </div>
            <div className="form-group">
              <label>Job Role</label>
              <select name="JobRole" value={formData.JobRole || ''} onChange={handleChange} required>
                <option value="">Select Job Role</option>
                <option value="Healthcare Representative">Healthcare Representative</option><option value="Human Resources">Human Resources</option><option value="Laboratory Technician">Laboratory Technician</option><option value="Manager">Manager</option><option value="Manufacturing Director">Manufacturing Director</option><option value="Research Director">Research Director</option><option value="Research Scientist">Research Scientist</option><option value="Sales Executive">Sales Executive</option><option value="Sales Representative">Sales Representative</option>
              </select>
            </div>
            <div className="form-group">
              <label>Business Travel</label>
              <select name="BusinessTravel" value={formData.BusinessTravel || ''} onChange={handleChange} required>
                <option value="">Select Travel Frequency</option><option value="Non-Travel">Non-Travel</option><option value="Travel_Rarely">Travel Rarely</option><option value="Travel_Frequently">Travel Frequently</option>
              </select>
            </div>
            <div className="form-group">
              <label>Education Level</label>
              <select name="Education" value={formData.Education ?? ''} onChange={handleChange} required>
                <option value="">Select Education</option><option value="1">Below College</option><option value="2">College</option><option value="3">Bachelor</option><option value="4">Master</option><option value="5">Doctor</option>
              </select>
            </div>
            <div className="form-group">
              <label>Education Field</label>
              <select name="EducationField" value={formData.EducationField || ''} onChange={handleChange} required>
                <option value="">Select Field</option><option value="Human Resources">Human Resources</option><option value="Life Sciences">Life Sciences</option><option value="Marketing">Marketing</option><option value="Medical">Medical</option><option value="Other">Other</option><option value="Technical Degree">Technical Degree</option>
              </select>
            </div>
            <div className="form-group">
              <label>Distance From Home (km)</label>
              <input type="number" name="DistanceFromHome" min="1" value={formData.DistanceFromHome ?? ''} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label>Job Level</label>
              <select name="JobLevel" value={formData.JobLevel ?? ''} onChange={handleChange} required>
                <option value="">Select Job Level</option><option value="1">Level 1</option><option value="2">Level 2</option><option value="3">Level 3</option><option value="4">Level 4</option><option value="5">Level 5</option>
              </select>
            </div>
          </div>

          <h3 className="prediction-section-title">Work and Compensation</h3>
          <div className="prediction-fields">
            <div className="form-group"><label>Daily Rate</label><input type="number" name="DailyRate" min="0" value={formData.DailyRate ?? ''} onChange={handleChange} required /></div>
            <div className="form-group"><label>Hourly Rate</label><input type="number" name="HourlyRate" min="0" value={formData.HourlyRate ?? ''} onChange={handleChange} required /></div>
            <div className="form-group"><label>Monthly Income</label><input type="number" name="MonthlyIncome" min="0" value={formData.MonthlyIncome ?? ''} onChange={handleChange} required /></div>
            <div className="form-group"><label>Monthly Rate</label><input type="number" name="MonthlyRate" min="0" value={formData.MonthlyRate ?? ''} onChange={handleChange} required /></div>
            <div className="form-group"><label>Percent Salary Hike</label><input type="number" name="PercentSalaryHike" min="0" value={formData.PercentSalaryHike ?? ''} onChange={handleChange} required /></div>
            <div className="form-group">
              <label>Overtime</label>
              <select name="OverTime" value={formData.OverTime || ''} onChange={handleChange} required><option value="">Select Overtime</option><option value="No">No</option><option value="Yes">Yes</option></select>
            </div>
            <div className="form-group">
              <label>Performance Rating</label>
              <select name="PerformanceRating" value={formData.PerformanceRating ?? ''} onChange={handleChange} required><option value="">Select Rating</option><option value="3">Excellent (3)</option><option value="4">Outstanding (4)</option></select>
            </div>
            <div className="form-group"><label>Stock Option Level</label><select name="StockOptionLevel" value={formData.StockOptionLevel ?? ''} onChange={handleChange} required><option value="">Select Level</option><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></div>
            <div className="form-group"><label>Number of Companies Worked</label><input type="number" name="NumCompaniesWorked" min="0" value={formData.NumCompaniesWorked ?? ''} onChange={handleChange} required /></div>
          </div>

          <h3 className="prediction-section-title">Experience and Satisfaction</h3>
          <div className="prediction-fields">
            <div className="form-group"><label>Total Working Years</label><input type="number" name="TotalWorkingYears" min="0" value={formData.TotalWorkingYears ?? ''} onChange={handleChange} required /></div>
            <div className="form-group"><label>Years at Company</label><input type="number" name="YearsAtCompany" min="0" value={formData.YearsAtCompany ?? ''} onChange={handleChange} required /></div>
            <div className="form-group"><label>Years in Current Role</label><input type="number" name="YearsInCurrentRole" min="0" value={formData.YearsInCurrentRole ?? ''} onChange={handleChange} required /></div>
            <div className="form-group"><label>Years Since Last Promotion</label><input type="number" name="YearsSinceLastPromotion" min="0" value={formData.YearsSinceLastPromotion ?? ''} onChange={handleChange} required /></div>
            <div className="form-group"><label>Years With Current Manager</label><input type="number" name="YearsWithCurrManager" min="0" value={formData.YearsWithCurrManager ?? ''} onChange={handleChange} required /></div>
            <div className="form-group"><label>Training Times Last Year</label><input type="number" name="TrainingTimesLastYear" min="0" value={formData.TrainingTimesLastYear ?? ''} onChange={handleChange} required /></div>
            <div className="form-group">
              <label>Environment Satisfaction</label>
              <select name="EnvironmentSatisfaction" value={formData.EnvironmentSatisfaction ?? ''} onChange={handleChange} required><option value="">Select Rating</option><option value="1">Low (1)</option><option value="2">Medium (2)</option><option value="3">High (3)</option><option value="4">Very High (4)</option></select>
            </div>
            <div className="form-group">
              <label>Job Involvement</label>
              <select name="JobInvolvement" value={formData.JobInvolvement ?? ''} onChange={handleChange} required><option value="">Select Rating</option><option value="1">Low (1)</option><option value="2">Medium (2)</option><option value="3">High (3)</option><option value="4">Very High (4)</option></select>
            </div>
            <div className="form-group">
              <label>Job Satisfaction</label>
              <select name="JobSatisfaction" value={formData.JobSatisfaction ?? ''} onChange={handleChange} required><option value="">Select Rating</option><option value="1">Low (1)</option><option value="2">Medium (2)</option><option value="3">High (3)</option><option value="4">Very High (4)</option></select>
            </div>
            <div className="form-group">
              <label>Relationship Satisfaction</label>
              <select name="RelationshipSatisfaction" value={formData.RelationshipSatisfaction ?? ''} onChange={handleChange} required><option value="">Select Rating</option><option value="1">Low (1)</option><option value="2">Medium (2)</option><option value="3">High (3)</option><option value="4">Very High (4)</option></select>
            </div>
            <div className="form-group">
              <label>Work-Life Balance</label>
              <select name="WorkLifeBalance" value={formData.WorkLifeBalance ?? ''} onChange={handleChange} required><option value="">Select Rating</option><option value="1">Bad (1)</option><option value="2">Good (2)</option><option value="3">Better (3)</option><option value="4">Best (4)</option></select>
            </div>
          </div>

          <button type="submit" disabled={loading}>
            {loading ? 'Analysing...' : 'Predict Attrition'}
          </button>
        </div>
        </fieldset>
      </form>

      {error && (
        <div className="panel prediction-message prediction-error">
          <strong>Request Error</strong>
          <p>{error}</p>
        </div>
      )}

      {result && (
        <div className="panel prediction-result">
          <p className="eyebrow">MODEL ASSESSMENT</p>
          <h3>Prediction Result</h3>
          <h2 className={result.prediction === 'Likely to Leave' ? 'red-text' : 'green-text'}>
            {result.prediction}
          </h2>

          <div className="prediction-result-details">
            <div>
              <span>Estimated attrition probability</span>
              <strong>{Number(result.attrition_probability).toFixed(2)}%</strong>
            </div>
            <div>
              <span>Decision threshold</span>
              <strong>{result.threshold}%</strong>
            </div>
          </div>

          {historyWarning && <div role="alert" className="api-notice api-error">{historyWarning}</div>}

          <p>{result.message || 'This prediction is decision support only, not a final HR decision.'}</p>

          <p className="analytics-disclaimer">
            This is a model estimate based on the information entered. It should not be used alone to make employment decisions.
          </p>

          <div className="retention-ai-box">
            <div className="retention-ai-heading">
              <span>AI RETENTION RECOMMENDATIONS</span>
              <strong>{result.risk_level || '—'} Risk</strong>
            </div>

            {result.pending ? (
              <p className="retention-muted" role="status">Preparing recommendations...</p>
            ) : result.insight_error ? (
              <div className="api-notice api-error" role="alert">
                <div>
                  <strong>Recommendations unavailable</strong>
                  <p>{result.insight_error}</p>
                </div>
                <button type="button" disabled={loading} onClick={retryRecommendations}>
                  Retry recommendations
                </button>
              </div>
            ) : (
              <>
                <div className="retention-recommendations">
                  <strong>Select actions for the retention plan</strong>

                  {(result.retention_recommendations || []).length === 0 ? (
                    <p className="retention-muted">
                      No rule-based recommendations were generated for this employee.
                      You can still create a plan and add HR notes.
                    </p>
                  ) : (
                    result.retention_recommendations.map((item, index) => (
                      <label className="retention-action" key={`${item.feature}-${index}`}>
                        <input
                          type="checkbox"
                          disabled={savingPlan || planCreated}
                          checked={selectedActions.includes(item.recommended_action)}
                          onChange={(event) => {
                            setSelectedActions(current =>
                              event.target.checked
                                ? [...current, item.recommended_action]
                                : current.filter(action => action !== item.recommended_action)
                            )
                          }}
                        />
                        <span>
                          <b>{item.priority} priority · {item.feature}</b>
                          <small>{item.recommended_action}</small>
                        </span>
                      </label>
                    ))
                  )}
                </div>

                <div className="form-group">
                  <label>Target review date</label>
                  <input
                    type="date"
                    disabled={savingPlan || planCreated}
                    value={targetDate}
                    onChange={event => setTargetDate(event.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>HR notes</label>
                  <textarea
                    rows="3"
                    disabled={savingPlan || planCreated}
                    maxLength={4000}
                    value={notes}
                    onChange={event => setNotes(event.target.value)}
                    placeholder="Add context, agreed support or follow-up details..."
                  />
                </div>

                <button
                  type="button"
                  className="retention-primary"
                  onClick={handleCreateRetentionPlan}
                  disabled={savingPlan || planCreated}
                >
                  {savingPlan
                    ? 'Saving plan...'
                    : planCreated
                      ? 'Retention Plan Created'
                      : 'Create Retention Plan'}
                </button>

                {planMessage && (
                  <p className="retention-muted">{planMessage}</p>
                )}

                {planCreated && (
                  <button
                    type="button"
                    onClick={onOpenRetentionPlans}
                  >
                    View Retention Plans
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}


const navigation = [
  { name: 'Overview', icon: '◫' },
  { name: 'Employee Analytics', icon: '♙' },
  { name: 'Predictions', icon: '◎' },
  { name: 'What-if Simulator', icon: '↗' },
  { name: 'Retention Plans', icon: '✧' },
  { name: 'Model Insights', icon: '⌘' },
  { name: 'Prediction History', icon: '◷' },
  { name: 'Risk Analytics', icon: '\u25F4' },
]

function slug(page) {
  return page.toLowerCase().replaceAll(' ', '-')
}

function currentPage() {
  return navigation.find(item => slug(item.name) === location.hash.slice(1))?.name || 'Overview'
}

function setActivePage(page) {
  location.hash = slug(page)
}

function lockedOnReload() {
  try {
    return sessionStorage.getItem('retainai.private') === 'yes'
  } catch {
    return false
  }
}

// A previously opened tab can refer to a chunk replaced by a later release.
class PageBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="api-notice api-error" role="alert">
        <p>This page could not load. Check your connection and reload to get the latest version.</p>
        <button onClick={() => location.reload()}>Reload page</button>
      </div>
    )
  }
}

function App() {
  const [activePage, selectPage] = useState(currentPage)
  const [darkMode, setDarkMode] = useState(true)
  const [account, showAccount] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [locked, setLocked] = useState(lockedOnReload)

  useEffect(() => {
    const navigate = () => selectPage(currentPage())
    function updateWorkspace() {
      const authenticated = Boolean(currentSession())
      setSignedIn(authenticated)
      setLocked(!authenticated)
      try {
        sessionStorage.setItem('retainai.private', authenticated ? 'yes' : 'no')
      } catch { /* Storage can be disabled. No credential is persisted. */ }
    }
    window.addEventListener('hashchange', navigate)
    window.addEventListener('workspacechange', updateWorkspace)
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('workspacechange', updateWorkspace)
    }
  }, [])

  function closeAccount() {
    setLocked(false)
    showAccount(false)
    if (!currentSession()) {
      try { sessionStorage.removeItem('retainai.private') } catch { /* Storage disabled. */ }
    }
  }

  const { status, check } = useConnection()
  const connected = status === 'Online'
  const unavailable = status === 'Unavailable' || status === 'Offline'

  return (
    <div className={darkMode ? 'app dark' : 'app light'} data-connection={status}>

      {(account || locked) && (
        <WorkspaceDialog signedIn={signedIn} locked={locked} onClose={closeAccount} />
      )}

      {/* SIDEBAR */}
      <aside className="sidebar">

        <div className="brand">
          <div className="brand-icon">E</div>
          <div>
            <h2>RetainAI</h2>
            <span>INTELLIGENCE PLATFORM</span>
          </div>
        </div>

        <div className="workspace">
          <span className="workspace-dot"></span>
          HR WORKSPACE
        </div>

        <p className="nav-heading">WORKSPACE</p>

        <nav className="navigation">
          {navigation.map((item) => (
            <button
              key={item.name}
              aria-label={item.name}
              aria-current={activePage === item.name ? 'page' : undefined}
              title={item.name}
              className={`nav-item ${activePage === item.name ? 'active' : ''}`}
              onClick={() => setActivePage(item.name)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.name}
              {item.name === 'Predictions' && (
                <span className="nav-badge">AI</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="system-status">
            <span className="status-dot"></span>
            <div>
              <strong>AI Engine {status}</strong>
              <small>{connected ? 'API connected' : unavailable ? 'Connection interrupted' : 'Checking server'}</small>
            </div>
          </div>

          <button className="profile" onClick={() => showAccount(true)}>
            <div className="avatar">HR</div>
            <div className="profile-info">
              <strong>{signedIn ? 'Passkey workspace' : 'Demo workspace'}</strong>
              <small>{signedIn ? 'Manage session' : 'Sign in with a passkey'}</small>
            </div>
            <span className="profile-menu">•••</span>
          </button>
        </div>

      </aside>

      {/* MAIN CONTENT */}
      <main className="main-content">

        <header className="topbar">
          <div>
            <p className="breadcrumb">Workspace / <span>{activePage}</span></p>
            <h1>{activePage}</h1>
          </div>

          <div className="topbar-actions">
            <span className="live-indicator">
              <span></span> {connected ? 'LIVE DASHBOARD' : status.toUpperCase()}
            </span>

            <button
              className="theme-button"
              onClick={() => setDarkMode(!darkMode)}
              title="Toggle theme"
              aria-label="Toggle theme" aria-pressed={darkMode}
            >
              {darkMode ? '☀' : '☾'}
            </button>

            <button className="top-avatar" onClick={() => showAccount(true)}
              title="Workspace and sign-in" aria-label="Workspace and sign-in">{signedIn ? 'Me' : 'HR'}</button>
          </div>
        </header>

        {status === 'Connecting' && (
          <div className="api-notice" role="status">
            <span className="api-spinner" aria-hidden="true" />
            <div>
              <strong>Connecting to the AI engine</strong>
              <p>The server may be waking up. This can take about two minutes.</p>
            </div>
          </div>
        )}
        {unavailable && (
          <div className="api-notice api-error" role="status">
            <div>
              <strong>{status === 'Offline' ? 'You are offline' : 'Server connection interrupted'}</strong>
              <p>Check your connection. Checking the server again will not repeat any saves.</p>
            </div>
            <button type="button" onClick={check}>Check connection</button>
          </div>
        )}

        <PageBoundary key={activePage}>
        <Suspense key={signedIn ? 'private' : 'demo'} fallback={<p role="status">Loading dashboard...</p>}>
        {!locked && (activePage === 'Overview' ? (

          <>
            {/* WELCOME SECTION */}
            <section className="welcome-section">
              <div>
                <p className="eyebrow">INTELLIGENT WORKFORCE ANALYTICS</p>
                <h2>Welcome to your <span>AI workspace.</span></h2>
                <p className="welcome-description">
                  Monitor employee trends, understand attrition patterns,
                  and explore intelligent retention insights.
                </p>
              </div>

              <div className="welcome-decoration">
                <div className="orbit orbit-one"></div>
                <div className="orbit orbit-two"></div>
                <div className="orbit-core">✦</div>
              </div>
            </section>

            {/* STATISTICS */}
            <section className="stats-grid">

              <div className="stat-card">
                <div className="stat-top">
                  <span>Total Employees</span>
                  <span className="stat-icon purple">♙</span>
                </div>
                <h2>1,470</h2>
                <p className="stat-note">Benchmark workforce dataset</p>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span>Employees Stayed</span>
                  <span className="stat-icon green">✓</span>
                </div>
                <h2>1,233</h2>
                <p className="stat-note">83.88% of employees</p>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span>Employees Left</span>
                  <span className="stat-icon red">↗</span>
                </div>
                <h2>237</h2>
                <p className="stat-note">16.12% attrition rate</p>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span>Model ROC-AUC</span>
                  <span className="stat-icon cyan">✧</span>
                </div>
                <h2>0.80</h2>
                <p className="stat-note">Logistic Regression</p>
              </div>

            </section>

            {/* ANALYTICS */}
            <section className="analytics-grid">

              <div className="panel attrition-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Attrition Overview</h3>
                    <p>Employee distribution across the workforce</p>
                  </div>
                  <span className="panel-menu">•••</span>
                </div>

                <div className="donut-area">
                  <div className="donut-chart">
                    <div className="donut-center">
                      <strong>16.12%</strong>
                      <span>Attrition</span>
                    </div>
                  </div>

                  <div className="chart-legend">
                    <div>
                      <span className="legend-dot stayed"></span>
                      <div>
                        <strong>Stayed</strong>
                        <small>1,233 employees</small>
                      </div>
                    </div>

                    <div>
                      <span className="legend-dot left"></span>
                      <div>
                        <strong>Left</strong>
                        <small>237 employees</small>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="panel department-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Department Overview</h3>
                    <p>Employee distribution by department</p>
                  </div>
                  <span className="panel-menu">•••</span>
                </div>

                <div className="department-list">
                  <div className="department-item">
                    <div className="department-label">
                      <span>Research & Development</span>
                      <strong>961</strong>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill purple-fill" style={{ width: '65.4%' }}></div>
                    </div>
                  </div>

                  <div className="department-item">
                    <div className="department-label">
                      <span>Sales</span>
                      <strong>446</strong>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill cyan-fill" style={{ width: '30.3%' }}></div>
                    </div>
                  </div>

                  <div className="department-item">
                    <div className="department-label">
                      <span>Human Resources</span>
                      <strong>63</strong>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill pink-fill" style={{ width: '4.3%' }}></div>
                    </div>
                  </div>
                </div>
              </div>

            </section>

            {/* BOTTOM SECTION */}
            <section className="bottom-grid">

              <div className="panel insight-panel">
                <div className="insight-icon">✦</div>
                <div>
                  <p className="eyebrow">AI INSIGHT</p>
                  <h3>Understand employee retention better.</h3>
                  <p>
                    Explore employee satisfaction, overtime, and career
                    development patterns to understand workforce trends.
                  </p>
                </div>
              </div>

              <div className="panel model-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Model Information</h3>
                    <p>Current prediction engine</p>
                  </div>
                  <span className="online-tag">{status.toUpperCase()}</span>
                </div>

                <div className="model-details">
                  <span>Algorithm</span>
                  <strong>Logistic Regression</strong>
                </div>

                <div className="model-details">
                  <span>Evaluation ROC-AUC</span>
                  <strong>0.8004</strong>
                </div>

                <div className="model-details">
                  <span>Evaluation threshold</span>
                  <strong>60%</strong>
                </div>
              </div>

            </section>

            <footer className="footer">
              Employee Retention AI <span>•</span> Academic project
              <span className="footer-right">AI predictions are estimates, not certainty.</span>
            </footer>
          </>

        ) : activePage === 'Employee Analytics' ? (

          <EmployeeAnalyticsPage />

        ) : activePage === 'Predictions' ? (

          <PredictionsPage onOpenRetentionPlans={() => setActivePage('Retention Plans')} />

        ) : activePage === 'What-if Simulator' ? (

          <WhatIfSimulatorPage status={status} />

        ) : activePage === 'Model Insights' ? (

          <ModelInsightsPage />

        ) : activePage === 'Prediction History' ? (

          <PredictionHistoryPage />

        ) : activePage === 'Risk Analytics' ? (

          <RiskAnalyticsPage />

        ) : (
          <RetentionPlansPage />
        ))}
        </Suspense>
        </PageBoundary>

      </main>
    </div>
  )
}

export default App
