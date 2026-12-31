import { metricText } from './presentation'
const descriptions = {
  Accuracy: 'Share of all correctly classified profiles',
  Precision: 'Share of flagged profiles that actually left',
  Recall: 'Share of actual departures flagged',
  'F1-score': 'Harmonic mean of precision and recall',
  'ROC-AUC': 'How well scores rank departures above stays',
  'Average precision': 'Precision averaged across increases in recall',
}
import { useState } from 'react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import { useApiRead } from './useApi'
import { metrics, pretty, evaluationRows, pct } from './work'
import { Panel, Stats, Table, Exports, Loading, ErrorText } from './Kit'
import { Bars, Ring } from './Charts'
function Curve({ title, points, x, y, diagonal }) {
  return (
    <Panel title={title}>
      <small>
        {y} vs {x}
      </small>
      <div className="plot">
        <ResponsiveContainer width="100%" height={230}>
          <LineChart data={points} margin={{ top: 8, right: 20, bottom: 8, left: -20 }}>
            <CartesianGrid vertical={false} stroke="var(--edge)" />
            <XAxis dataKey="x" type="number" domain={[0, 1]} tick={{ fill: 'var(--muted)' }} />
            <YAxis domain={[0, 1]} tick={{ fill: 'var(--muted)' }} />
            <Tooltip
              formatter={(v) => [Number(v).toFixed(3), y]}
              labelFormatter={(v) => x + ' ' + Number(v).toFixed(3)}
              contentStyle={{ background: 'var(--panel)', border: '1px solid var(--edge)' }}
            />
            {diagonal && (
              <ReferenceLine
                segment={[
                  { x: 0, y: 0 },
                  { x: 1, y: 1 },
                ]}
                stroke="var(--muted)"
                strokeDasharray="4 5"
              />
            )}
            <Line
              dataKey="y"
              stroke="var(--accent)"
              dot={points.length < 10}
              strokeWidth={3}
              animationDuration={400}
              isAnimationActive={!matchMedia('(prefers-reduced-motion: reduce)').matches}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  )
}
export default function Performance() {
  const { data: d, error, retry } = useApiRead('/api/performance'),
    [cell, set] = useState(3)
  if (error) return <ErrorText error={error} retry={retry} />
  if (!d) return <Loading />
  return (
    <>
      <header>
        <b>Logistic regression · {d.version}</b>
        <Exports
          title="Model evaluation"
          rows={evaluationRows(d)}
          summary="IBM benchmark · stratified held-out test"
        />
      </header>
      <p>
        Held-out benchmark · {d.train.toLocaleString()} training rows · {d.test} test rows ·{' '}
        {d.threshold * 100}% benchmark decision threshold. Scores at or above it are flagged. Workspace
        thresholds do not change these results.
      </p>
      <Stats items={Object.entries(metrics(d)).map(([k, v]) => [k, metricText(k, v), descriptions[k]])} />
      <p>
        Of {d.report[1].support} actual departures, the model flagged {d.matrix[1][1]} and missed{' '}
        {d.matrix[1][0]}. These benchmark results may not generalize to other organizations.
      </p>
      <div className="grid duo">
        <Panel title="Confusion matrix">
          <small>Rows show actual class · Columns show predicted class</small>
          <div className="matrix">
            <i />
            <b>Stay</b>
            <b>Leave</b>
            {d.matrix.map((row, i) => (
              <div className="contents" key={i}>
                <b>{i ? 'Left' : 'Stayed'}</b>
                {row.map((n, j) => (
                  <button key={j} aria-pressed={cell === i * 2 + j} onClick={() => set(i * 2 + j)}>
                    {n}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <p>
            {
              [
                'Correctly predicted stays',
                'Stays flagged as leaving',
                'Departures missed',
                'Departures correctly flagged',
              ][cell]
            }{' '}
            · {d.matrix.flat()[cell]}
          </p>
        </Panel>
        <Ring
          title="Test class distribution"
          data={[
            ['Stayed', d.report[0].support, 'Low'],
            ['Left', d.report[1].support, 'High'],
          ]}
        />
        <Curve
          title={'ROC · AUC ' + d.auc.toFixed(4)}
          points={d.roc}
          x="False positive rate"
          y="Recall"
          diagonal
        />
        <Curve title="Precision–recall" points={d.pr} x="Recall" y="Precision" />
        <Curve
          title={'Calibration · Brier ' + d.brier.toFixed(4)}
          points={d.calibration}
          x="Mean predicted"
          y="Observed rate"
          diagonal
        />
        {d.comparison.length > 0 && <Bars title="Training CV · Mean F1" data={d.comparison} />}
      </div>
      <small>
        Calibration compares predicted probabilities with observed departure rates. Points near the diagonal
        indicate closer agreement. Lower Brier scores mean smaller squared errors.
      </small>
      <Panel title="Classification report">
        <Table
          rows={['0', '1', 'macro avg', 'weighted avg']}
          columns={[
            ['Class', (k) => ({ 0: 'Stayed', 1: 'Left' })[k] || k],
            ...['precision', 'recall', 'f1-score', 'support'].map((k) => [
              k,
              (r) => (k === 'support' ? d.report[r][k] : metricText(k, d.report[r][k])),
            ]),
          ]}
        />
      </Panel>
      <Bars
        title="Benchmark feature importance · mean absolute SHAP"
        data={d.importance.slice(0, 10).map((r) => [pretty(r.feature), r.importance])}
      />
      <Panel title="Group diagnostics">
        <Table
          rows={d.fairness}
          columns={[
            ['Gender', (r) => r.name],
            ['Test rows', (r) => r.total],
            ['Actual departures', (r) => r.positives],
            ['Recall', (r) => pct(r.recall, 1)],
            ['False positive rate', (r) => pct(r.fpr, 1)],
          ]}
        />
        <p>
          Compare how often departures are detected and stays are incorrectly flagged across groups. Gender,
          age and marital status enter the model. Small groups and binary benchmark categories limit
          interpretation. These rates cannot establish fairness. Check calibration before interpreting
          scores as probabilities.
        </p>
      </Panel>
      <details>
        <summary>Evaluation methodology and limitations</summary>
        <p>
          IBM HR · stratified 80/20 split, seed 42. The dashboard replays the held-out set using the saved
          pipeline. Neither employee number nor target is an input. The API checks employee separation and
          scaler means against training data. Training used imputation, scaling and one-hot encoding inside
          the pipeline.
        </p>
        <p>
          Thirty inputs plus previous experience, tenure ratio, role ratio and companies per working year.
          Five-fold training comparison from reports/react_model_comparison.csv. Threshold chosen by
          out-of-fold F1 on training rows. Calibration uses eight quantile bins. Benchmark consistency is
          separate from predictive accuracy. No independent real-world validation.
        </p>
      </details>
    </>
  )
}
