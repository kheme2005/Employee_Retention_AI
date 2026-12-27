
import { useEffect, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine
} from 'recharts'

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
).replace(/\/$/, '')

export default function ModelInsightsPage() {
  const [summary, setSummary] = useState(null)
  const [employeeNumber, setEmployeeNumber] = useState('')
  const [employee, setEmployee] = useState(null)
  const [loading, setLoading] = useState(true)
  const [employeeLoading, setEmployeeLoading] = useState(false)
  const [error, setError] = useState('')
  const [employeeError, setEmployeeError] = useState('')

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/insights/summary`)
      .then(async response => {
        if (!response.ok) {
          throw new Error('Could not load model insights.')
        }
        return response.json()
      })
      .then(setSummary)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  async function explainEmployee(event) {
    event.preventDefault()

    if (!employeeNumber.trim()) return

    setEmployeeLoading(true)
    setEmployeeError('')
    setEmployee(null)

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/insights/employee/${encodeURIComponent(employeeNumber)}`
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Employee lookup failed.')
      }

      setEmployee(data)
    } catch (err) {
      setEmployeeError(err.message)
    } finally {
      setEmployeeLoading(false)
    }
  }

  function formatFeature(value) {
    return value
      .replaceAll('_', ' ')
      .replace(/\b\w/g, char => char.toUpperCase())
  }

  const globalData = summary?.global_importance?.map(item => ({
    ...item,
    label: formatFeature(item.feature)
  })) || []

  const employeeData = employee?.top_contributors?.map(item => ({
    ...item,
    label: formatFeature(item.feature)
  })) || []

  const maxImpact = Math.max(
    0.01,
    ...employeeData.map(item => Math.abs(item.contribution))
  )

  return (
    <div className="model-insights-page">

      {/* PAGE INTRODUCTION */}
      <section className="analytics-intro">
        <div>
          <p className="eyebrow">MODEL EXPLAINABILITY</p>
          <h2>Understand the AI behind predictions</h2>
          <p>
            Explore which employee factors influence the model's
            attrition predictions using SHAP.
          </p>
        </div>

        <div className="mi-version">
          SHAP · Logistic Regression
        </div>
      </section>

      {/* LOADING AND ERROR */}
      {loading && (
        <div className="mi-panel">
          Calculating global SHAP insights...
        </div>
      )}

      {error && <div className="mi-error">{error}</div>}

      {/* GLOBAL INSIGHTS */}
      {summary && (
        <>
          <section className="mi-stats">
            <div className="mi-panel">
              <span>Dataset employees</span>
              <strong>
                {summary.total_employees.toLocaleString()}
              </strong>
            </div>

            <div className="mi-panel">
              <span>Employees explained</span>
              <strong>{summary.explained_sample}</strong>
            </div>

            <div className="mi-panel">
              <span>Processed features</span>
              <strong>{summary.processed_features}</strong>
            </div>
          </section>

          {/* GLOBAL FEATURE IMPORTANCE CHART */}
          <section className="mi-panel mi-chart-panel">
            <div className="mi-heading">
              <div>
                <p className="eyebrow">GLOBAL EXPLANATION</p>
                <h3>Feature Importance Analysis</h3>
                <p>
                  Average absolute SHAP contribution across the
                  explained employee sample.
                </p>
              </div>
            </div>

            <div className="mi-chart">
              <ResponsiveContainer width="100%" height={430}>
                <BarChart
                  data={globalData}
                  layout="vertical"
                  margin={{
                    top: 10,
                    right: 35,
                    left: 15,
                    bottom: 10
                  }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="#44445a"
                  />

                  <XAxis
                    type="number"
                    stroke="#999"
                    tick={{ fill: '#999', fontSize: 11 }}
                  />

                  <YAxis
                    type="category"
                    dataKey="label"
                    width={155}
                    stroke="#999"
                    tick={{ fill: '#c9c9d5', fontSize: 11 }}
                  />

                  <Tooltip
                    cursor={{ fill: 'rgba(150,150,180,0.08)' }}
                    formatter={(value) => [
                      Number(value).toFixed(4),
                      'Mean |SHAP value|'
                    ]}
                  />

                  <Bar
                    dataKey="importance"
                    name="Importance"
                    radius={[0, 5, 5, 0]}
                  >
                    {globalData.map((item, index) => (
                      <Cell
                        key={item.feature}
                        fill={
                          item.average_contribution >= 0
                            ? '#ef6464'
                            : '#35bd91'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mi-legend">
              <span>
                <i className="mi-dot mi-red" />
                Positive average contribution
              </span>
              <span>
                <i className="mi-dot mi-green" />
                Negative average contribution
              </span>
            </div>
          </section>
        </>
      )}

      {/* INDIVIDUAL EMPLOYEE SEARCH */}
      <section className="mi-panel mi-individual">
        <p className="eyebrow">INDIVIDUAL EXPLANATION</p>

        <h3>Why did the model make this prediction?</h3>

        <p>
          Enter an Employee Number from the original employee dataset.
        </p>

        <form className="mi-search" onSubmit={explainEmployee}>
          <input
            type="number"
            min="1"
            placeholder="Enter Employee Number"
            value={employeeNumber}
            onChange={event => setEmployeeNumber(event.target.value)}
          />

          <button
            type="submit"
            disabled={employeeLoading || !employeeNumber.trim()}
          >
            {employeeLoading ? 'Analysing...' : 'Explain prediction'}
          </button>
        </form>

        {employeeError && (
          <div className="mi-error">{employeeError}</div>
        )}

        {/* INDIVIDUAL SHAP RESULTS */}
        {employee && (
          <div className="mi-result">

            <div className="mi-result-header">
              <div>
                <span>Employee #{employee.employee_number}</span>
                <h3>{employee.prediction}</h3>
                <span className={`mi-risk-badge ${employee.risk_level?.toLowerCase()}`}>
                  {employee.risk_level} Risk
                </span>
              </div>

              <strong>{employee.attrition_probability}%</strong>
            </div>

            <p>
              Actual dataset outcome:{' '}
              <b>{employee.actual_attrition}</b>
            </p>

            <h4>Individual SHAP Contribution Analysis</h4>

            <p className="mi-chart-description">
              Factors on the right increase the model's attrition
              output. Factors on the left decrease it.
            </p>

            <div className="mi-chart">
              <ResponsiveContainer
                width="100%"
                height={Math.max(300, employeeData.length * 55)}
              >
                <BarChart
                  data={employeeData}
                  layout="vertical"
                  margin={{
                    top: 10,
                    right: 25,
                    left: 15,
                    bottom: 10
                  }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="#44445a"
                  />

                  <XAxis
                    type="number"
                    domain={[-maxImpact * 1.2, maxImpact * 1.2]}
                    stroke="#999"
                    tick={{ fill: '#999', fontSize: 11 }}
                  />

                  <YAxis
                    type="category"
                    dataKey="label"
                    width={155}
                    stroke="#999"
                    tick={{ fill: '#c9c9d5', fontSize: 11 }}
                  />

                  <ReferenceLine
                    x={0}
                    stroke="#aaa"
                    strokeWidth={1.5}
                  />

                  <Tooltip
                    cursor={{ fill: 'rgba(150,150,180,0.08)' }}
                    formatter={(value) => [
                      Number(value).toFixed(4),
                      'SHAP contribution'
                    ]}
                  />

                  <Bar
                    dataKey="contribution"
                    name="SHAP contribution"
                    radius={[4, 4, 4, 4]}
                  >
                    {employeeData.map(item => (
                      <Cell
                        key={item.feature}
                        fill={
                          item.contribution > 0
                            ? '#ef6464'
                            : '#35bd91'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mi-legend">
              <span>
                <i className="mi-dot mi-red" />
                Increases attrition output
              </span>

              <span>
                <i className="mi-dot mi-green" />
                Decreases attrition output
              </span>
            </div>

            <h4>Contribution Details</h4>

            {employee.top_contributors.map(item => (
              <div className="mi-factor" key={item.feature}>
                <div className="mi-factor-label">
                  <span>{formatFeature(item.feature)}</span>

                  <strong>
                    {item.contribution > 0 ? '+' : ''}
                    {item.contribution.toFixed(3)}
                  </strong>
                </div>

                <small
                  className={
                    item.contribution > 0 ? 'mi-risk' : 'mi-safe'
                  }
                >
                  {item.direction}
                </small>
              </div>
            ))}
            {/* PERSONALIZED RETENTION RECOMMENDATIONS */}
<section className="mi-recommendations">
  <div className="mi-recommendation-heading">
    <div>
      <p className="eyebrow">AI-POWERED HR GUIDANCE</p>
      <h4>Personalized Retention Recommendations</h4>
      <p>
        Suggested actions based on this employee's data
        and SHAP explanation.
      </p>
    </div>

    <span className="mi-recommendation-count">
      {employee.recommendation_count} Actions
    </span>
  </div>

  {employee.retention_recommendations?.length > 0 ? (
    <div className="mi-recommendation-list">
      {employee.retention_recommendations.map((item, index) => (
        <article
          className="mi-recommendation-card"
          key={`${item.feature}-${index}`}
        >
          <div className="mi-recommendation-top">
            <span className="mi-recommendation-number">
              {String(index + 1).padStart(2, '0')}
            </span>

            <span className={`mi-priority ${item.priority.toLowerCase()}`}>
              {item.priority} Priority
            </span>
          </div>

          <h5>{formatFeature(item.feature)}</h5>

          <p className="mi-concern">
            {item.concern}
          </p>

          <div className="mi-action">
            <strong>Recommended HR Action</strong>
            <p>{item.recommended_action}</p>
          </div>

          <small>
            SHAP contribution: +{item.shap_contribution.toFixed(3)}
          </small>
        </article>
      ))}
    </div>
  ) : (
    <div className="mi-no-recommendations">
      No specific recommendations were triggered by the current
      recommendation rules. Continue regular employee engagement.
    </div>
  )}
</section>

            <p className="mi-note">
              {employee.explanation_scale} These contributions explain
              the model's output; they do not prove cause and effect.
            </p>
          </div>
        )}
      </section>

      <p className="mi-disclaimer">
        SHAP explanations describe how the trained model uses available
        features. They do not establish causation or replace human
        HR judgement.
      </p>

    </div>
  )
}
