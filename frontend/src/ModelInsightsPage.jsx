import { useState, useEffect } from 'react'
import { useWork, pretty, label } from './work'
import { api } from './api'
import { useApiRead } from './useApi'
import { Bars } from './Charts'
import { Panel, Badge, PersonSelect, ErrorText, Loading, Table } from './Kit'
export function Explanation({ person }) {
  const { go, create } = useWork(),
    [data, set] = useState(null),
    [error, fail] = useState(''),
    [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    api('/api/insights/manual', {
      method: 'POST',
      signal,
      body: JSON.stringify({ employee_data: person.employee_data }),
    })
      .then((d) => {
        if (!signal.aborted) set(d)
      })
      .catch((e) => {
        if (!signal.aborted) fail(e.message)
      })
    return () => controller.abort()
  }, [person, attempt])
  if (error)
    return (
      <ErrorText
        error={error}
        retry={() => {
          fail('')
          retry(attempt + 1)
        }}
      />
    )
  if (!data) return <Loading />
  const changes = data.waterfall.map((x, i) => ({
    ...x,
    end: data.baseline + data.waterfall.slice(0, i + 1).reduce((n, r) => n + r.contribution, 0),
  }))
  const values = [data.baseline, ...changes.map((x) => x.end)],
    min = Math.min(...values),
    span = Math.max(...values) - min || 1
  return (
    <>
      <Panel title={label(person)} tools={<Badge value={data.risk_level} />}>
        <h2>
          {data.attrition_probability}% · {data.prediction}
        </h2>
        <p>
          Positive values push the model toward leaving. Negative values push it toward staying. Log-odds
          are the scale the model adds these shifts on before converting to probability. A shift of one is
          not one percentage point.
        </p>
        <div className="row">
          <button onClick={() => go('What-If Simulator', person)}>Open simulator</button>
          <button className="primary" onClick={() => create(person)}>
            Create plan
          </button>
        </div>
      </Panel>
      <div className="grid duo">
        {[1, -1].map((sign) => (
          <Bars
            key={sign}
            title={sign === 1 ? 'Increasing risk' : 'Decreasing risk'}
            data={changes
              .filter((x) => x.contribution * sign > 0)
              .slice(0, 7)
              .map((x) => [pretty(x.feature), x.contribution, null, sign === 1 ? 'High' : 'Low'])}
          />
        ))}
      </div>
      <Panel title="Recommended conversations">
        {data.retention_recommendations.map((r) => (
          <div className="line" key={r.feature}>
            <Badge value={r.priority} />
            <span>{r.recommended_action}</span>
          </div>
        ))}
        {!data.retention_recommendations.length && <p>No rule-based actions suggested for these inputs.</p>}
      </Panel>
      <details>
        <summary>Technical details · SHAP waterfall</summary>
        <p>
          Start at {data.baseline.toFixed(4)} log-odds. Each shift adds the grouped feature contribution.
          Rounding can affect the final sum.
        </p>
        <Table
          size={40}
          rows={changes}
          columns={[
            ['Factor', (r) => pretty(r.feature)],
            ['Contribution', (r) => r.contribution],
            [
              'Cumulative shift',
              (r) => (
                <div className="water">
                  <i
                    className={r.contribution > 0 ? 'High' : 'Low'}
                    style={{
                      marginLeft: (100 * (Math.min(r.end, r.end - r.contribution) - min)) / span + '%',
                      width: (Math.abs(r.contribution) * 100) / span + '%',
                    }}
                  />
                </div>
              ),
            ],
            ['End', (r) => r.end.toFixed(4)],
          ]}
        />
      </details>
    </>
  )
}
export default function ModelInsightsPage() {
  const { target } = useWork(),
    [person, set] = useState(target),
    [global, tab] = useState(!target)
  const result = useApiRead(global ? '/api/insights/summary' : null)
  return (
    <>
      <div className="row">
        <button aria-pressed={global} onClick={() => tab(true)}>
          Global insights
        </button>
        <button aria-pressed={!global} onClick={() => tab(false)}>
          Individual insights
        </button>
      </div>
      <p>
        SHAP breaks a model score into feature contributions relative to a baseline. Global importance
        averages their size. Individual explanations show direction as well. These associations cannot
        establish cause.
      </p>
      {global ? (
        <>
          <ErrorText {...result} />
          {result.loading && <Loading />}
          {result.data && (
            <>
              <p>
                Benchmark model · Mean absolute SHAP on {result.data.explained_sample} benchmark
                observations. Importance measures contribution magnitude in log-odds.
              </p>
              <Bars
                title="Feature importance"
                data={result.data.global_importance.map((x) => [pretty(x.feature), x.importance])}
              />
            </>
          )}
        </>
      ) : (
        <>
          <PersonSelect value={person} set={set} />
          {person ? (
            <Explanation key={person.id || 'manual'} person={person} />
          ) : (
            <p>Select an employee or open an explanation from Predictions.</p>
          )}
        </>
      )}
    </>
  )
}
