import PredictionHistoryPage from './PredictionHistoryPage'
import RiskAnalyticsPage from './RiskAnalyticsPage'
import ModelInsightsPage from './ModelInsightsPage'
import RetentionPlansPage from './RetentionPlansPage'
import { useState, useEffect } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'
import './App.css'

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')


function PredictionsPage() {
  const [formData, setFormData] = useState({})
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Example values from the IBM HR Analytics benchmark dataset format.
  // These are sample values for testing, not a real employee record.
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

  const handleLoadSample = () => {
    setFormData(sampleEmployee)
    setResult(null)
    setError('')
  }

  // Clear every input and remove any previous prediction.
  const handleClearForm = () => {
    setFormData({})
    setResult(null)
    setError('')
  }

  const handleChange = (e) => {
    const { name, value, type } = e.target

    setFormData((previousData) => ({
      ...previousData,
      [name]: type === 'number' && value !== '' ? Number(value) : value,
    }))

    setError('')
    setResult(null)
  }

  const handlePredict = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setResult(null)

    try {
      const response = await fetch(`${API_BASE_URL}/api/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })

      const data = await response.json()

      if (!response.ok) {
        const detail = Array.isArray(data.detail)
          ? data.detail.map((item) => `${item.loc?.at(-1)}: ${item.msg}`).join(', ')
          : data.detail
        throw new Error(detail || 'Prediction failed. Please check the entered values.')
      }

      setResult(data)

// Save successful prediction in SQLite
try {
  const saveResponse = await fetch(
    `${API_BASE_URL}/api/history`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        employee_data: formData,
        prediction: data.prediction,
        attrition_probability: data.attrition_probability,
        threshold: data.threshold,
      }),
    }
  )

  if (!saveResponse.ok) {
    console.error('Prediction succeeded, but history could not be saved.')
  }
} catch (saveError) {
  console.error('History saving error:', saveError)
}
    } catch (err) {
      setError(err.message || 'Unable to connect to the prediction server.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="prediction-page">
      <div className="analytics-intro">
        <div>
          <p className="eyebrow">AI POWERED WORKFORCE INTELLIGENCE</p>
          <h2>Employee Attrition Prediction</h2>
          <p>Enter the employee's work-related information to estimate attrition risk.</p>
        </div>
      </div>

      <form onSubmit={handlePredict}>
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
      </form>

      {error && <div className="panel prediction-message prediction-error"><strong>Prediction Error</strong><p>{error}</p></div>}

      {result && (
        <div className="panel prediction-result">
          <p className="eyebrow">MODEL ASSESSMENT</p>
          <h3>Prediction Result</h3>
          <h2 className={result.prediction === 'Likely to Leave' ? 'red-text' : 'green-text'}>{result.prediction}</h2>
          <div className="prediction-result-details">
            <div><span>Estimated attrition probability</span><strong>{Number(result.attrition_probability).toFixed(2)}%</strong></div>
            <div><span>Decision threshold</span><strong>{result.threshold}%</strong></div>
          </div>
          <p>{result.message || 'This prediction is decision support only, not a final HR decision.'}</p>
          <p className="analytics-disclaimer">This is a model estimate based on the information entered. It should not be used alone to make employment decisions.</p>
        </div>
      )}
    </div>
  )
}

function EmployeeAnalyticsPage() {
  const [selectedDepartment, setSelectedDepartment] = useState('All')
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function fetchAnalytics() {
      try {
        setLoading(true)
        setError('')

        const url =
          `${API_BASE_URL}/api/analytics?department=${encodeURIComponent(selectedDepartment)}`

        const response = await fetch(url)

        if (!response.ok) {
          throw new Error('Unable to load employee analytics')
        }

        const data = await response.json()
        setAnalytics(data)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    fetchAnalytics()
  }, [selectedDepartment])

  if (loading) {
    return <div className="panel" style={{ padding: 24 }}>Loading employee analytics...</div>
  }

  if (error) {
    return (
      <div className="panel" style={{ padding: 24 }}>
        <h3>Unable to load analytics</h3>
        <p>{error}</p>
        <p>Check that your FastAPI backend is running.</p>
      </div>
    )
  }

  if (!analytics) return null

  return (
    <div className="employee-analytics">

      <div className="analytics-intro">
        <div>
          <p className="eyebrow">WORKFORCE DATA EXPLORATION</p>
          <h2>Employee Analytics</h2>
          <p>Explore real employee distribution and workforce patterns.</p>
        </div>

        <select
          value={selectedDepartment}
          onChange={(e) => setSelectedDepartment(e.target.value)}
          className="analytics-filter"
        >
          <option value="All">All Departments</option>
          <option value="Research & Development">Research & Development</option>
          <option value="Sales">Sales</option>
          <option value="Human Resources">Human Resources</option>
        </select>
      </div>

      <section className="analytics-summary">
        <div className="panel analytics-stat">
          <span>Total Employees</span>
          <h2>{analytics.total_employees.toLocaleString()}</h2>
        </div>

        <div className="panel analytics-stat">
          <span>Employees Stayed</span>
          <h2 className="green-text">{analytics.stayed.toLocaleString()}</h2>
        </div>

        <div className="panel analytics-stat">
          <span>Employees Left</span>
          <h2 className="red-text">{analytics.left.toLocaleString()}</h2>
        </div>
      </section>

      <section className="analytics-chart-grid">

        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Department Distribution</h3>
              <p>Employee count by department</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.department_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                <XAxis dataKey="name" stroke="currentColor" />
                <YAxis stroke="currentColor" />
                <Tooltip />
                <Bar
                  dataKey="employees"
                  fill="#8b7cff"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Attrition Distribution</h3>
              <p>Employees who stayed versus left</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.attrition_distribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={105}
                  innerRadius={65}
                  paddingAngle={4}
                >
                  <Cell fill="#24c99a" />
                  <Cell fill="#fa6685" />
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Job Satisfaction</h3>
              <p>Employee count by satisfaction rating</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.job_satisfaction}>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                <XAxis dataKey="rating" stroke="currentColor" />
                <YAxis stroke="currentColor" />
                <Tooltip />
                <Bar
                  dataKey="employees"
                  fill="#38bdf8"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Work-Life Balance</h3>
              <p>Employee count by work-life balance rating</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.work_life_balance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                <XAxis dataKey="rating" stroke="currentColor" />
                <YAxis stroke="currentColor" />
                <Tooltip />
                <Bar
                  dataKey="employees"
                  fill="#b18cff"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

        </div>

        {/* ATTRITION BY DEPARTMENT */}
        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Attrition by Department</h3>
              <p>Comparison of employees who stayed and left</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.attrition_by_department}>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                <XAxis dataKey="name" stroke="currentColor" />
                <YAxis stroke="currentColor" />
                <Tooltip />
                <Legend />
                <Bar dataKey="Stayed" fill="#24c99a" />
                <Bar dataKey="Left" fill="#fa6685" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ATTRITION BY JOB ROLE */}
        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Attrition by Job Role</h3>
              <p>Retention comparison across job roles</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">

<BarChart
  data={analytics.attrition_by_job_role}
  layout="vertical"
  margin={{ top: 5, right: 25, left: 25, bottom: 5 }}
>
  <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
  <XAxis type="number" stroke="currentColor" />
  <YAxis
    type="category"
    dataKey="name"
    width={150}
    stroke="currentColor"
    fontSize={11}
  />
  <Tooltip />
  <Legend />
  <Bar dataKey="Stayed" fill="#24c99a" />
  <Bar dataKey="Left" fill="#fa6685" />
</BarChart>

            </ResponsiveContainer>
          </div>
        </div>

      </section>


      <p className="analytics-disclaimer">
        Source: IBM HR Analytics benchmark dataset.
        Attrition and satisfaction figures are descriptive statistics,
        not predictions.
      </p>

    </div>
  )
}

function App() {
  const [activePage, setActivePage] = useState('Overview')
  const [darkMode, setDarkMode] = useState(true)

  const navigation = [
    { name: 'Overview', icon: '◫' },
    { name: 'Employee Analytics', icon: '♙' },
    { name: 'Predictions', icon: '◎' },
    { name: 'Retention Plans', icon: '✧' },
    { name: 'Model Insights', icon: '⌘' },
    { name: 'Prediction History', icon: '◷' },
    { name: 'Risk Analytics', icon: '?' },
  ]

  return (
    <div className={darkMode ? 'app dark' : 'app light'}>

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
              <strong>AI Engine Online</strong>
              <small>System operational</small>
            </div>
          </div>

          <div className="profile">
            <div className="avatar">HR</div>
            <div className="profile-info">
              <strong>HR Administrator</strong>
              <small>Workspace account</small>
            </div>
            <span className="profile-menu">•••</span>
          </div>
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
              <span></span> LIVE DASHBOARD
            </span>

            <button
              className="theme-button"
              onClick={() => setDarkMode(!darkMode)}
              title="Toggle theme"
            >
              {darkMode ? '☀' : '☾'}
            </button>

            <div className="top-avatar">HR</div>
          </div>
        </header>

        {activePage === 'Overview' ? (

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
                  <span className="online-tag">ONLINE</span>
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

          <PredictionsPage />

        ) : activePage === 'Model Insights' ? (

          <ModelInsightsPage />

        ) : activePage === 'Prediction History' ? (

          <PredictionHistoryPage />

        ) : activePage === 'Risk Analytics' ? (

          <RiskAnalyticsPage />

        ) : activePage === 'Retention Plans' ? (

          <RetentionPlansPage />

        ) : (

          <section className="coming-soon panel">
            <div className="coming-icon">✧</div>
            <p className="eyebrow">RETAINAI WORKSPACE</p>
            <h2>{activePage}</h2>
            <p>This section is being prepared. We'll connect it to the AI backend as we build the application.</p>
            <button onClick={() => setActivePage('Overview')}>
              Back to Overview
            </button>
          </section>

        )}

      </main>
    </div>
  )
}

export default App
