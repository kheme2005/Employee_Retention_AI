import { useApiRead } from './useApi'
import {
  useWork,
  historyRows,
  planRows,
  outcomeRows,
  directoryRows,
  batchRows,
  scenarioRows,
  evaluationRows,
} from './work'
import { Panel, Exports, ErrorText } from './Kit'
export default function Reports() {
  const { people, plans, batches, scenarios, outcomes, go, name } = useWork()
  const history = useApiRead('/api/history'),
    evaluation = useApiRead('/api/performance')
  const reports = {
    Workforce: [['Workforce analytics', directoryRows(people), 'Employee Analytics']],
    'Predictions and risk': [
      ['Employee predictions', historyRows(history.data?.records || []), 'Prediction History'],
      ['Bulk prediction', batchRows(batches[0]?.results || []), 'Import & Bulk Prediction'],
      ['Risk analytics', directoryRows(people.filter((p) => p.risk_level)), 'Risk Analytics'],
      ['Scenario comparison', scenarioRows(scenarios), 'What-If Simulator'],
    ],
    Retention: [
      ['Retention plans', planRows(plans), 'Retention Plans'],
      ['Retention outcomes', outcomeRows(outcomes, plans), 'Retention Outcomes'],
    ],
    'Model evaluation': [
      ['Model evaluation', evaluation.data ? evaluationRows(evaluation.data) : [[]], 'Model Performance'],
    ],
  }
  return (
    <>
      <p>
        {name} · Exports exclude HR notes and employee names. Keep downloaded files private. Open a page to
        apply filters or export individual details.
      </p>
      <ErrorText {...history} />
      <ErrorText {...evaluation} />
      {Object.entries(reports).map(([category, entries]) => (
        <section className="stack" key={category}>
          <h2>{category}</h2>
          <div className="grid duo">
            {entries.map(([title, rows, page]) => (
              <Panel key={title} title={title}>
                <small>
                  {rows.length - 1} rows ·{' '}
                  {title === 'Bulk prediction'
                    ? 'Latest batch'
                    : title === 'Model evaluation'
                      ? 'Held-out benchmark'
                      : 'Workspace'}
                </small>
                <Exports
                  title={title}
                  rows={rows}
                  summary={
                    'Active profiles ' +
                    people.length +
                    ' · High risk ' +
                    people.filter((p) => p.risk_level === 'High').length +
                    ' · Open plans ' +
                    plans.filter((p) => !p.archived && p.status !== 'Completed').length
                  }
                />
                <button className="link" onClick={() => go(page)}>
                  Open {page}
                </button>
              </Panel>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
