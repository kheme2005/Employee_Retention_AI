import { useState } from 'react'
import { api, currentSession } from './api'
import { usePlanRequest } from './usePlanRequest'
import { useWork, pretty, directoryRows } from './work'
import { Badge, Exports, PersonSelect, Panel, ErrorText } from './Kit'
import { Fields, Snapshot } from './Fields'
export default function PredictionsPage() {
  const { target, go, signed, refresh, create, notify } = useWork()
  const [person, choose] = useState(target)
  const [step, move] = useState(0)
  const [review, show] = useState(false)
  const onOpenRetentionPlans = () => go('Retention Plans')

  const [formData, setFormData] = useState(target?.employee_data || {})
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

  const handlePredict = async (e) => {
    e.preventDefault()
    if (loading || savingPlan || result) return
    if (!review) {
      if (step === 3) show(true)
      else move(step + 1)
      return
    }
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
          person_id: signed ? person?.id : undefined,
          benchmark_number: !signed && person ? Number(person.number) : undefined,
          prediction: data.prediction,
          attrition_probability: data.attrition_probability,
          threshold: data.threshold,
        }),
      })
        .then(() => {
          refresh()
        })
        .catch(() => {
          notify('History save could not be confirmed. Check your records.', true)
          setHistoryWarning(
            'Prediction succeeded. History save could not be confirmed. Check Prediction History before submitting again.',
          )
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
      setSelectedActions((insights.retention_recommendations || []).map((item) => item.recommended_action))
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
      refresh()
      setPlanCreated(true)
      setPlanMessage(`Retention plan #${data.id} saved successfully.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingPlan(false)
    }
  }

  function reset(p) {
    choose(p)
    setFormData(p?.employee_data || {})
    setResult(null)
    setError('')
    move(0)
    show(false)
    resetPlanFields()
  }
  return (
    <div className="stack prediction-page">
      <Panel
        title="Employee profile"
        tools={
          <div className="row">
            {!signed && (
              <button
                disabled={loading || savingPlan}
                className="sample-fill-button"
                onClick={() => {
                  reset(null)
                  handleLoadSample()
                }}
              >
                Load sample employee
              </button>
            )}
            <button disabled={loading || savingPlan} onClick={() => reset(person)}>
              Reset form
            </button>
            <button
              disabled={loading || savingPlan}
              className="clear-form-button"
              onClick={() => {
                reset(null)
                handleClearForm()
              }}
            >
              Clear form
            </button>
          </div>
        }
      >
        <fieldset disabled={loading || savingPlan}>
          <PersonSelect value={person} set={reset} />
          <form className="stack prediction-form" onSubmit={handlePredict}>
            <div className="steps">
              {['Employment', 'Compensation', 'Experience', 'Satisfaction', 'Review'].map((name, i) => (
                <span key={i} className={i === (review ? 4 : step) ? 'chosen' : ''}>
                  {i + 1} · {name}
                </span>
              ))}
            </div>
            {review ? (
              <Snapshot data={formData} />
            ) : (
              <Fields
                key={step}
                data={formData}
                step={step}
                change={(d) => {
                  choose(null)
                  setResult(null)
                  setFormData(d)
                }}
              />
            )}
            <div className="row">
              <button
                type="button"
                disabled={!review && !step}
                onClick={() => {
                  setResult(null)
                  if (review) show(false)
                  else move(step - 1)
                }}
              >
                Previous
              </button>
              <button type="submit" className="primary" disabled={!!result}>
                {loading
                  ? 'Processing…'
                  : review
                    ? 'Predict attrition'
                    : step === 3
                      ? 'Review inputs'
                      : 'Next'}
              </button>
            </div>
          </form>
        </fieldset>
        <ErrorText error={error} />
      </Panel>
      {result && (
        <div className="panel prediction-result">
          <header>
            <div className="gauge" style={{ '--score': result.attrition_probability + '%' }}>
              <b>{result.attrition_probability}%</b>
            </div>
            <Badge value={result.risk_level} />
            <Exports
              title="Prediction summary"
              rows={directoryRows([
                { ...result, employee_data: formData, number: person?.number || 'Manual' },
              ])}
            />
          </header>
          <div className="row">
            <button onClick={() => go('What-If Simulator', person || { employee_data: formData })}>
              Open simulator
            </button>
            <button onClick={() => go('Model Insights', person || { employee_data: formData })}>
              Explain score
            </button>
            {person && (
              <button className="primary" onClick={() => create(person)}>
                Create Retention Plan
              </button>
            )}
          </div>
          {result.top_contributors?.slice(0, 4).map((x) => (
            <p key={x.feature}>
              {pretty(x.feature)} · {x.contribution.toFixed(3)} log-odds
            </p>
          ))}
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

          {historyWarning && (
            <div role="alert" className="api-notice api-error">
              {historyWarning}
            </div>
          )}

          <p>{result.message || 'This prediction is decision support only, not a final HR decision.'}</p>

          <p className="analytics-disclaimer">
            This is a model estimate based on the information entered. It should not be used alone to make
            employment decisions.
          </p>

          <div className="retention-ai-box">
            <div className="retention-ai-heading">
              <span>AI RETENTION RECOMMENDATIONS</span>
              <strong>{result.risk_level || '—'} Risk</strong>
            </div>

            {result.pending ? (
              <p className="retention-muted" role="status">
                Preparing recommendations...
              </p>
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
                      No rule-based recommendations were generated for this employee. You can still create a
                      plan and add HR notes.
                    </p>
                  ) : (
                    result.retention_recommendations.map((item, index) => (
                      <label className="retention-action" key={`${item.feature}-${index}`}>
                        <input
                          type="checkbox"
                          disabled={savingPlan || planCreated || !!person}
                          checked={selectedActions.includes(item.recommended_action)}
                          onChange={(event) => {
                            setSelectedActions((current) =>
                              event.target.checked
                                ? [...current, item.recommended_action]
                                : current.filter((action) => action !== item.recommended_action),
                            )
                          }}
                        />
                        <span>
                          <b>
                            {item.priority} priority · {item.feature}
                          </b>
                          <small>{item.recommended_action}</small>
                        </span>
                      </label>
                    ))
                  )}
                </div>

                {!person && (
                  <>
                    <div className="form-group">
                      <label>Target completion date</label>
                      <input
                        type="date"
                        disabled={savingPlan || planCreated}
                        value={targetDate}
                        onChange={(event) => setTargetDate(event.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label>HR notes</label>
                      <textarea
                        rows="3"
                        disabled={savingPlan || planCreated}
                        maxLength={4000}
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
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

                    {planMessage && <p className="retention-muted">{planMessage}</p>}

                    {planCreated && (
                      <button type="button" onClick={onOpenRetentionPlans}>
                        View Retention Plans
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
