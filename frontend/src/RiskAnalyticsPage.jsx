import { useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid
} from 'recharts'
import './RiskAnalyticsPage.css'

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
).replace(/\/$/, '')

const RISK_COLORS = {
  High: '#ef6464',
  Medium: '#e5aa49',
  Low: '#35bd91'
}

const formatCurrency = value =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(value) || 0)

export default function RiskAnalyticsPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [riskFilter, setRiskFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [sortOrder, setSortOrder] = useState('desc')
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [employeeProfile, setEmployeeProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')

  async function openEmployeeProfile(employee) {
    setSelectedEmployee(employee)
    setEmployeeProfile(null)
    setProfileError('')
    setProfileLoading(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/insights/employee/${employee.employee_number}`
      )
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.detail || 'Unable to load employee profile.')
      }

      setEmployeeProfile(result)
    } catch (err) {
      setProfileError(err.message || 'Something went wrong.')
    } finally {
      setProfileLoading(false)
    }
  }

  function closeEmployeeProfile() {
    setSelectedEmployee(null)
    setEmployeeProfile(null)
    setProfileError('')
  }

  async function loadAnalytics() {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/risk-analytics`)
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.detail || 'Unable to load risk analytics.')
      }

      setData(result)
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAnalytics()
  }, [])

  const riskDistribution = useMemo(() => {
    if (!data) return []

    return [
      { name: 'High Risk', value: data.high_risk || 0, color: RISK_COLORS.High },
      { name: 'Medium Risk', value: data.medium_risk || 0, color: RISK_COLORS.Medium },
      { name: 'Low Risk', value: data.low_risk || 0, color: RISK_COLORS.Low }
    ]
  }, [data])

  const departmentChartData = useMemo(() => {
    return (data?.department_risk || []).map(item => ({
      department: item.department === 'Research & Development'
        ? 'R&D'
        : item.department,
      High: item.high || 0,
      Medium: item.medium || 0,
      Low: item.low || 0
    }))
  }, [data])

  const departments = useMemo(() => {
    return [...new Set(
      (data?.employees || []).map(employee => employee.department)
    )].sort()
  }, [data])

  const filteredEmployees = useMemo(() => {
    if (!data?.employees) return []

    const query = search.trim().toLowerCase()

    return data.employees
      .filter(employee => {
        const matchesDepartment =
          departmentFilter === 'All' ||
          employee.department === departmentFilter

        const matchesRisk =
          riskFilter === 'All' ||
          employee.risk_level === riskFilter

        const matchesSearch =
          !query ||
          String(employee.employee_number).includes(query) ||
          employee.job_role?.toLowerCase().includes(query) ||
          employee.department?.toLowerCase().includes(query)

        return matchesDepartment && matchesRisk && matchesSearch
      })
      .sort((a, b) =>
        sortOrder === 'desc'
          ? b.attrition_probability - a.attrition_probability
          : a.attrition_probability - b.attrition_probability
      )
  }, [data, departmentFilter, riskFilter, search, sortOrder])

  const priorityEmployees = useMemo(() => {
    return (data?.employees || [])
      .filter(employee => employee.risk_level === 'High')
      .sort((a, b) =>
        b.attrition_probability - a.attrition_probability
      )
      .slice(0, 10)
  }, [data])

  const highPercentage = data?.total_employees
    ? ((data.high_risk / data.total_employees) * 100).toFixed(1)
    : '0.0'

  if (loading) {
    return (
      <div className="risk-page">
        <div className="risk-loading">
          <div className="risk-loader"></div>
          <h3>Analyzing employee risk...</h3>
          <p>Calculating predictions across the employee dataset.</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="risk-page">
        <section className="risk-error">
          <div className="risk-error-icon">!</div>
          <h2>Unable to load Risk Analytics</h2>
          <p>{error}</p>
          <button className="risk-primary-button" onClick={loadAnalytics}>
            Try Again
          </button>
        </section>
      </div>
    )
  }

  if (!data) return null

  return (
    <div className="risk-page">

      {/* PAGE HEADER */}
      <section className="risk-intro">
        <div>
          <p className="risk-eyebrow">WORKFORCE INTELLIGENCE</p>
          <h1>Employee Risk Analytics</h1>
          <p>
            Identify employee attrition risk, explore department trends,
            and prioritize HR attention using AI predictions.
          </p>
        </div>

        <button
          className="risk-refresh-button"
          onClick={loadAnalytics}
        >
          ↻ Refresh Analytics
        </button>
      </section>

      {/* SUMMARY CARDS */}
      <section className="risk-stats-grid">
        <div className="risk-stat-card">
          <div className="risk-stat-top">
            <span>Total Employees</span>
            <span className="risk-stat-icon blue">♙</span>
          </div>
          <h2>{data.total_employees.toLocaleString('en-IN')}</h2>
          <p>Employees analyzed</p>
        </div>

        <div className="risk-stat-card">
          <div className="risk-stat-top">
            <span>High Risk</span>
            <span className="risk-stat-icon red">!</span>
          </div>
          <h2 className="risk-number-high">{data.high_risk}</h2>
          <p>{highPercentage}% of employees</p>
        </div>

        <div className="risk-stat-card">
          <div className="risk-stat-top">
            <span>Medium Risk</span>
            <span className="risk-stat-icon amber">◷</span>
          </div>
          <h2 className="risk-number-medium">{data.medium_risk}</h2>
          <p>Employees needing monitoring</p>
        </div>

        <div className="risk-stat-card">
          <div className="risk-stat-top">
            <span>Low Risk</span>
            <span className="risk-stat-icon green">✓</span>
          </div>
          <h2 className="risk-number-low">{data.low_risk}</h2>
          <p>Lower predicted risk</p>
        </div>
      </section>

      {/* DISTRIBUTION CHARTS */}
      <section className="risk-charts-grid">

        <div className="risk-panel">
          <div className="risk-panel-heading">
            <div>
              <p className="risk-eyebrow">WORKFORCE OVERVIEW</p>
              <h3>Overall Risk Distribution</h3>
            </div>
            <span className="risk-panel-tag">All employees</span>
          </div>

          <div className="risk-pie-layout">
            <div className="risk-pie-chart">
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={riskDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={68}
                    outerRadius={100}
                    paddingAngle={4}
                    stroke="none"
                  >
                    {riskDistribution.map(item => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => [
                      `${value} employees`,
                      name
                    ]}
                    contentStyle={{
                      background: '#172033',
                      border: '1px solid #344158',
                      borderRadius: '10px',
                      color: '#fff'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="risk-pie-center">
                <strong>{data.total_employees}</strong>
                <span>Employees</span>
              </div>
            </div>

            <div className="risk-legend">
              {riskDistribution.map(item => (
                <div className="risk-legend-item" key={item.name}>
                  <span
                    className="risk-legend-dot"
                    style={{ background: item.color }}
                  ></span>
                  <div>
                    <strong>{item.name}</strong>
                    <span>{item.value} employees</span>
                  </div>
                  <b>
                    {((item.value / data.total_employees) * 100).toFixed(1)}%
                  </b>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="risk-panel">
          <div className="risk-panel-heading">
            <div>
              <p className="risk-eyebrow">DEPARTMENT COMPARISON</p>
              <h3>Risk by Department</h3>
            </div>
            <span className="risk-panel-tag">Employee count</span>
          </div>

          <div className="risk-department-chart">
            <ResponsiveContainer width="100%" height={290}>
              <BarChart
                data={departmentChartData}
                margin={{ top: 12, right: 12, left: -15, bottom: 5 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#344158"
                  vertical={false}
                />
                <XAxis
                  dataKey="department"
                  tick={{ fill: '#aab5c8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#aab5c8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: '#172033',
                    border: '1px solid #344158',
                    borderRadius: '10px',
                    color: '#fff'
                  }}
                />
                <Legend />
                <Bar dataKey="High" stackId="risk" fill={RISK_COLORS.High} />
                <Bar dataKey="Medium" stackId="risk" fill={RISK_COLORS.Medium} />
                <Bar
                  dataKey="Low"
                  stackId="risk"
                  fill={RISK_COLORS.Low}
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* DEPARTMENT DETAILS */}
      <section className="risk-panel risk-department-panel">
        <div className="risk-panel-heading">
          <div>
            <p className="risk-eyebrow">DEPARTMENT BREAKDOWN</p>
            <h3>Department Risk Summary</h3>
          </div>
        </div>

        <div className="risk-table-wrap">
          <table className="risk-table">
            <thead>
              <tr>
                <th>Department</th>
                <th>Total Employees</th>
                <th>High Risk</th>
                <th>Medium Risk</th>
                <th>Low Risk</th>
                <th>High Risk %</th>
              </tr>
            </thead>
            <tbody>
              {(data.department_risk || []).map(item => (
                <tr key={item.department}>
                  <td className="risk-department-name">{item.department}</td>
                  <td>{item.total}</td>
                  <td className="risk-number-high">{item.high}</td>
                  <td className="risk-number-medium">{item.medium}</td>
                  <td className="risk-number-low">{item.low}</td>
                  <td>
                    <div className="risk-percentage-cell">
                      <div className="risk-mini-track">
                        <span
                          style={{
                            width: `${item.total ? item.high / item.total * 100 : 0}%`
                          }}
                        ></span>
                      </div>
                      {item.total
                        ? (item.high / item.total * 100).toFixed(1)
                        : '0.0'}%
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* PRIORITY EMPLOYEES */}
      <section className="risk-panel risk-priority-panel">
        <div className="risk-panel-heading">
          <div>
            <p className="risk-eyebrow">HR ATTENTION REQUIRED</p>
            <h3>Highest-Risk Employees</h3>
            <p className="risk-panel-description">
              Top 10 employees with the highest predicted attrition probability.
            </p>
          </div>
          <span className="risk-priority-tag">Top 10 priority</span>
        </div>

        <div className="risk-table-wrap">
          <table className="risk-table">
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Department</th>
                <th>Job Role</th>
                <th>Monthly Income</th>
                <th>Overtime</th>
                <th>Risk Probability</th>
              </tr>
            </thead>
            <tbody>
              {priorityEmployees.map(employee => (
                <tr key={employee.employee_number}>
                  <td className="risk-employee-id">
                    <button
                      type="button"
                      className="risk-employee-link"
                      onClick={() => openEmployeeProfile(employee)}
                      title="View employee risk profile"
                    >
                      #{employee.employee_number}
                    </button>
                  </td>
                  <td>{employee.department}</td>
                  <td>{employee.job_role}</td>
                  <td>{formatCurrency(employee.monthly_income)}</td>
                  <td>
                    <span className={
                      employee.overtime === 'Yes'
                        ? 'risk-overtime yes'
                        : 'risk-overtime no'
                    }>
                      {employee.overtime}
                    </span>
                  </td>
                  <td>
                    <div className="risk-probability">
                      <strong>
                        {Number(employee.attrition_probability).toFixed(2)}%
                      </strong>
                      <span className="risk-progress-track">
                        <span
                          style={{
                            width: `${employee.attrition_probability}%`
                          }}
                        ></span>
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* EMPLOYEE EXPLORER */}
      <section className="risk-panel risk-explorer">
        <div className="risk-panel-heading">
          <div>
            <p className="risk-eyebrow">EMPLOYEE DIRECTORY</p>
            <h3>Explore Employee Risk</h3>
            <p className="risk-panel-description">
              Search and filter all {data.total_employees} analyzed employees.
            </p>
          </div>
          <span className="risk-panel-tag">
            {filteredEmployees.length} results
          </span>
        </div>

        <div className="risk-filters">
          <div className="risk-search-box">
            <span>⌕</span>
            <input
              type="text"
              placeholder="Search employee ID, role or department..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <select
            value={departmentFilter}
            onChange={event => setDepartmentFilter(event.target.value)}
          >
            <option value="All">All Departments</option>
            {departments.map(department => (
              <option key={department} value={department}>
                {department}
              </option>
            ))}
          </select>

          <select
            value={riskFilter}
            onChange={event => setRiskFilter(event.target.value)}
          >
            <option value="All">All Risk Levels</option>
            <option value="High">High Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="Low">Low Risk</option>
          </select>

          <select
            value={sortOrder}
            onChange={event => setSortOrder(event.target.value)}
          >
            <option value="desc">Highest Probability</option>
            <option value="asc">Lowest Probability</option>
          </select>
        </div>

        <div className="risk-table-wrap">
          <table className="risk-table">
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Department</th>
                <th>Job Role</th>
                <th>Years at Company</th>
                <th>Risk Level</th>
                <th>Probability</th>
                <th>Prediction</th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.slice(0, 100).map(employee => (
                <tr key={employee.employee_number}>
                  <td className="risk-employee-id">
                    <button
                      type="button"
                      className="risk-employee-link"
                      onClick={() => openEmployeeProfile(employee)}
                      title="View employee risk profile"
                    >
                      #{employee.employee_number}
                    </button>
                  </td>
                  <td>{employee.department}</td>
                  <td>{employee.job_role}</td>
                  <td>{employee.years_at_company}</td>
                  <td>
                    <span className={`risk-badge ${employee.risk_level.toLowerCase()}`}>
                      {employee.risk_level}
                    </span>
                  </td>
                  <td>
                    <strong>
                      {Number(employee.attrition_probability).toFixed(2)}%
                    </strong>
                  </td>
                  <td>{employee.prediction}</td>
                </tr>
              ))}

              {filteredEmployees.length === 0 && (
                <tr>
                  <td colSpan="7" className="risk-empty">
                    No employees match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filteredEmployees.length > 100 && (
          <p className="risk-table-note">
            Showing the first 100 of {filteredEmployees.length} matching employees.
            Use search and filters to narrow the results.
          </p>
        )}
      </section>

      {/* EMPLOYEE RISK PROFILE */}
      {selectedEmployee && (
        <div
          className="risk-profile-overlay"
          onClick={event => {
            if (event.target === event.currentTarget) {
              closeEmployeeProfile()
            }
          }}
        >
          <section
            className="risk-profile-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="risk-profile-title"
          >
            <div className="risk-profile-header">
              <div>
                <p className="risk-eyebrow">INDIVIDUAL EMPLOYEE ANALYSIS</p>
                <h2 id="risk-profile-title">
                  Employee #{selectedEmployee.employee_number}
                </h2>
                <p>
                  {selectedEmployee.job_role} ? {selectedEmployee.department}
                </p>
              </div>

              <button
                type="button"
                className="risk-profile-close"
                onClick={closeEmployeeProfile}
                aria-label="Close employee profile"
              >
                ?
              </button>
            </div>

            {profileLoading && (
              <div className="risk-profile-status">
                <div className="risk-loader"></div>
                <h3>Generating employee explanation...</h3>
                <p>Loading SHAP contributions and HR recommendations.</p>
              </div>
            )}

            {profileError && (
              <div className="risk-profile-error">
                <p>{profileError}</p>
                <button
                  type="button"
                  className="risk-primary-button"
                  onClick={() => openEmployeeProfile(selectedEmployee)}
                >
                  Try Again
                </button>
              </div>
            )}

            {employeeProfile && (
              <div className="risk-profile-content">

                <div className="risk-profile-summary">
                  <div className="risk-profile-metric">
                    <span>Attrition Probability</span>
                    <strong>
                      {Number(employeeProfile.attrition_probability).toFixed(2)}%
                    </strong>
                  </div>

                  <div className="risk-profile-metric">
                    <span>Risk Level</span>
                    <strong>
                      <span className={`risk-badge ${employeeProfile.risk_level.toLowerCase()}`}>
                        {employeeProfile.risk_level}
                      </span>
                    </strong>
                  </div>

                  <div className="risk-profile-metric">
                    <span>Model Prediction</span>
                    <strong className="risk-profile-prediction">
                      {employeeProfile.prediction}
                    </strong>
                  </div>
                </div>

                <div className="risk-profile-section">
                  <div className="risk-profile-section-heading">
                    <div>
                      <p className="risk-eyebrow">MODEL EXPLAINABILITY</p>
                      <h3>Key Risk Factors</h3>
                    </div>
                    <span className="risk-panel-tag">SHAP analysis</span>
                  </div>

                  <p className="risk-profile-description">
                    These factors show how the model's prediction is influenced.
                    Positive contributions increase predicted risk; negative
                    contributions reduce it.
                  </p>

                  <div className="risk-factor-list">
                    {(employeeProfile.top_contributors || []).map((item, index) => (
                      <div className="risk-factor-item" key={`${item.feature}-${index}`}>
                        <div className="risk-factor-main">
                          <strong>{item.feature}</strong>
                          <span className={
                            Number(item.contribution) > 0
                              ? 'risk-factor-positive'
                              : 'risk-factor-negative'
                          }>
                            {Number(item.contribution) > 0 ? '+' : ''}
                            {Number(item.contribution).toFixed(4)}
                          </span>
                        </div>
                        <p>{item.direction}</p>
                      </div>
                    ))}

                    {(!employeeProfile.top_contributors ||
                      employeeProfile.top_contributors.length === 0) && (
                      <p className="risk-profile-empty">
                        No SHAP contribution data is available.
                      </p>
                    )}
                  </div>

                  <p className="risk-profile-footnote">
                    Contribution values are in log-odds, not percentages.
                  </p>
                </div>

                <div className="risk-profile-section risk-action-section">
                  <div className="risk-profile-section-heading">
                    <div>
                      <p className="risk-eyebrow">HR ACTION CENTER</p>
                      <h3>Retention Recommendations</h3>
                    </div>
                    <span className="risk-panel-tag">
                      {employeeProfile.recommendation_count || 0} suggested actions
                    </span>
                  </div>

                  {(employeeProfile.retention_recommendations || []).length > 0 ? (
                    <div className="risk-recommendation-list">
                      {employeeProfile.retention_recommendations.map((item, index) => (
                        <article
                          className="risk-recommendation-card"
                          key={`${item.feature}-${index}`}
                        >
                          <div className="risk-recommendation-top">
                            <strong>{item.feature}</strong>
                            <span className={`risk-priority-badge ${item.priority.toLowerCase()}`}>
                              {item.priority} Priority
                            </span>
                          </div>

                          <p className="risk-recommendation-concern">
                            {item.concern}
                          </p>

                          <div className="risk-recommended-action">
                            <span>RECOMMENDED HR ACTION</span>
                            <p>{item.recommended_action}</p>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="risk-profile-empty">
                      <strong>No specific retention action was generated.</strong>
                      <p>
                        The current recommendation rules did not identify a
                        qualifying factor for this employee. HR can still
                        conduct a regular employee check-in.
                      </p>
                    </div>
                  )}
                </div>

                <div className="risk-profile-disclaimer">
                  <strong>Important:</strong> {employeeProfile.message}
                  HR recommendations are advisory and should be reviewed
                  with the employee's actual circumstances.
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* DISCLAIMER */}
      <div className="risk-disclaimer">
        <span>ⓘ</span>
        <p>
          <strong>Important:</strong> Risk scores are predictions generated
          by a machine learning model. They do not confirm that an employee
          will resign. HR teams should review individual circumstances and
          use these insights responsibly.
        </p>
      </div>

    </div>
  )
}
