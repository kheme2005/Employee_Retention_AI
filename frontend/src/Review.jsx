import { setupComplete, stamp, displayDate, zone } from './presentation'
import { useState } from 'react'
import { ArrowRight, BookOpen, X } from 'lucide-react'
import { Panel, ErrorText, Loading, Pick, Table, Empty, Stats } from './Kit'
import { Bars } from './Charts'
import { useWork, useTask, post } from './work'
import { useApiRead } from './useApi'

export function Welcome() {
  const work = useWork(),
    { signed, go } = work,
    key = 'retainai.guide.' + work.guide_key
  const [visible, show] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'seen'
    } catch {
      return true
    }
  })
  function dismiss() {
    show(false)
    try {
      localStorage.setItem(key, 'seen')
    } catch {
      /* tab-only */
    }
  }
  if (!visible || setupComplete(work)) return null
  return (
    <div className="welcome-section">
      <div>
        <h2>{signed ? 'Set up your private workspace' : 'Welcome to the demo'}</h2>
        <p>
          {signed
            ? 'Import fictional records, score profiles and schedule a follow-up.'
            : 'Explore the read-only benchmark. Your saved demo activity belongs to this browser.'}
        </p>
      </div>
      <div className="row">
        <button
          onClick={() => {
            dismiss()
            go('Getting Started')
          }}
        >
          <BookOpen />
          Getting started
        </button>
        <button aria-label="Dismiss welcome" onClick={dismiss}>
          <X />
        </button>
      </div>
    </div>
  )
}

export function Guide() {
  const { go, signed, guide_key, people, plans, outcomes, has_predictions, scenarios } = useWork()
  const key = 'retainai.guide.' + guide_key
  const [learned, mark] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key + '.tasks') || '{}') || {}
    } catch {
      return {}
    }
  })
  function save(next) {
    mark(next)
    try {
      localStorage.setItem(key + '.tasks', JSON.stringify(next))
      if (!Object.keys(next).length) localStorage.removeItem(key)
    } catch {
      /* session only */
    }
  }
  const automatic = {
    'Import & Bulk Prediction': people.length > 0,
    Predictions: has_predictions,
    'Retention Plans': plans.length > 0,
    'Retention Outcomes': outcomes.length > 0,
  }
  if (signed) automatic['What-If Simulator'] = scenarios.length > 0
  const steps = [
    [
      signed ? 'Import & Bulk Prediction' : 'Employees',
      signed
        ? 'Download a template, use fictional profiles and resolve all validation errors before import.'
        : 'Open a read-only benchmark profile. Sign in to keep private employees separate.',
    ],
    [
      'Predictions',
      'Choose a profile or enter the 30 inputs. Review before scoring. Saved predictions keep their original risk bands.',
    ],
    [
      'Model Insights',
      'Explore feature contributions. Review sensitive attributes and the limits of this benchmark.',
    ],
    [
      'What-If Simulator',
      'Compare up to three named scenarios. Saving a scenario does not edit the original profile.',
    ],
    [
      'Retention Plans',
      'Select suggested actions, set a target and use the board or status menu to track work.',
    ],
    [
      'Retention Outcomes',
      'Record a real follow-up separately from completion. Only report known results.',
    ],
    [
      'Historical Analytics',
      'Check changes across recorded dates and review how threshold changes affect the bands.',
    ],
    [
      'Workspace Settings',
      'Manage the workspace label and risk boundaries. Settings apply only to this workspace.',
    ],
  ]
  const complete = steps.filter(([page]) => automatic[page] ?? learned[page]).length
  return (
    <>
      <Panel
        title={complete + ' of ' + steps.length + ' steps complete'}
        tools={<button onClick={() => save({})}>Reset progress</button>}
      >
        <progress value={complete} max={steps.length} aria-label="Getting started progress" />
        <small>
          Reset clears reading progress and welcome dismissal. Steps backed by existing records stay
          complete.
        </small>
      </Panel>
      <div className="grid duo">
        {steps.map(([page, description], i) => (
          <Panel key={page} title={i + 1 + ' · ' + page}>
            <p>{description}</p>
            {page in automatic ? (
              <strong>{automatic[page] ? 'Complete' : 'Awaiting saved records'}</strong>
            ) : (
              <label className="inline">
                <input
                  type="checkbox"
                  checked={!!learned[page]}
                  onChange={(e) => save({ ...learned, [page]: e.target.checked })}
                />
                Reviewed
              </label>
            )}
            <button className="link" onClick={() => go(page)}>
              Open {page}
              <ArrowRight />
            </button>
          </Panel>
        ))}
      </div>
    </>
  )
}
export function Activity() {
  const [search, query] = useState(''),
    [category, filter] = useState(''),
    [page, set] = useState(1)
  const { data, error, retry, loading } = useApiRead(
    '/api/work/activity?' + new URLSearchParams({ search, category, page }),
    200,
  )
  return (
    <Panel title="Workspace activity" className="activity-log">
      <div className="row filters">
        <input
          type="search"
          placeholder="Search activity"
          aria-label="Search activity"
          value={search}
          maxLength={90}
          onChange={(e) => {
            query(e.target.value)
            set(1)
          }}
        />
        <Pick
          title="All categories"
          items={['Employees', 'Imports', 'Predictions', 'Plans', 'Outcomes', 'Settings', 'Security']}
          value={category}
          set={(v) => {
            filter(v)
            set(1)
          }}
        />
      </div>
      <ErrorText error={error} retry={retry} />
      {loading && <Loading />}
      {data && (
        <>
          <Table
            rows={data.events}
            size={15}
            empty="No matching activity. New events appear here as you work."
            columns={[
              ['Time · ' + zone(), (r) => stamp(r.created)],
              ['Category', (r) => <span className="badge">{r.category}</span>],
              ['Activity', (r) => r.action],
              ['Count', (r) => r.quantity],
            ]}
          />
          <footer>
            <button disabled={page <= 1} onClick={() => set(page - 1)}>
              Previous
            </button>
            Page {page} · {data.total} events
            <button disabled={page * 15 >= data.total} onClick={() => set(page + 1)}>
              Next
            </button>
          </footer>
        </>
      )}
    </Panel>
  )
}

export function Trends() {
  const { data, error, retry } = useApiRead('/api/work/trends')
  if (error) return <ErrorText error={error} retry={retry} />
  if (!data) return <Loading />
  const days = new Map()
  function day(date) {
    if (!days.has(date)) days.set(date, { date })
    return days.get(date)
  }
  for (const row of data.counts) day(row.day).people = row.headcount
  for (const r of data.risk) {
    const item = day(r.day),
      k = r.risk_category?.split(' ')[0]
    item.saved = (item.saved || 0) + r.n
    item[k] = (item[k] || 0) + r.n
  }
  for (const r of data.actions) {
    const item = day(r.day),
      k = r.category === 'Plans' ? 'plans' : r.outcome
    item[k] = (item[k] || 0) + r.n
  }
  for (const d of days.values()) if (d.saved) for (const key of ['Low', 'Medium', 'High']) d[key] ??= 0
  const sorted = [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
  const charts = [
    ['Active employees', 'people'],
    ['Saved predictions', 'saved'],
    ['Plan changes', 'plans'],
    ['Retained outcomes', 'Retained'],
    ['Resignations', 'Resigned'],
    ['High-risk predictions', 'High'],
    ['Medium-risk predictions', 'Medium'],
    ['Low-risk predictions', 'Low'],
  ]
  return (
    <>
      <p>
        Recorded history by UTC date · Employee counts reflect the last recorded snapshot on that date.
        Predictions use saved bands, which can reflect different thresholds. Plan and outcome events begin
        when logging is enabled.
      </p>
      {!charts.some(([, k]) => sorted.filter((d) => d[k] != null).length >= 2) && (
        <Panel title="Start building a history">
          <Empty>
            A trend needs observations on at least two dates. Save predictions, update the workforce or
            record follow-ups to add observations.
          </Empty>
        </Panel>
      )}
      <div className="grid duo">
        {charts.map(([title, key]) => {
          const values = sorted.filter((d) => d[key] != null).slice(-14)
          return values.length >= 2 ? (
            <Bars
              key={key}
              title={title}
              summary={
                displayDate(values[0].date) +
                ' to ' +
                displayDate(values.at(-1).date) +
                ' · ' +
                values[0][key] +
                ' → ' +
                values.at(-1)[key] +
                ' (' +
                values.length +
                ' observed days)'
              }
              data={values.map((d) => [displayDate(d.date), d[key]])}
            />
          ) : null
        })}
      </div>
      <Panel title="Daily observations">
        <p>
          Charts cover up to 14 recorded dates. Dashes indicate unavailable observations. Outcome counts are
          follow-up entries grouped by recording date.
        </p>
        <Table
          rows={sorted.reverse()}
          columns={[
            ['Date', (r) => displayDate(r.date)],
            ['Employees', (r) => r.people],
            ['Predictions', (r) => r.saved],
            ...['Low', 'Medium', 'High'].map((k) => [k, (r) => (r.saved ? r[k] || 0 : null)]),
            ['Plan changes', (r) => r.plans],
            ...['Retained', 'Resigned', 'Follow-up Pending', 'Unknown'].map((k) => [k, (r) => r[k]]),
          ]}
        />
      </Panel>
    </>
  )
}

export function Thresholds() {
  const { thresholds, refresh } = useWork(),
    t = useTask()
  const [medium, lower] = useState(thresholds[0]),
    [high, upper] = useState(thresholds[1])
  const valid =
    Number.isInteger(+medium) && Number.isInteger(+high) && +medium > 0 && +medium < +high && +high < 100
  function save(m, h) {
    t.run(async () => {
      await post('/api/work/thresholds', { medium: m, high: h }, 'PATCH')
      lower(m)
      upper(h)
      await refresh('Risk settings updated')
    })
  }
  return (
    <Panel title="Risk thresholds">
      <p>
        Choose whole percentages from 1 to 99. High also sets the workspace decision threshold. Current
        scores are reclassified without changing probabilities. Saved records, scenarios and benchmark
        evaluation remain unchanged.
      </p>
      <Stats
        items={[
          ['Low', <span className="low-text">Below {thresholds[0]}%</span>],
          [
            'Medium',
            <span className="medium-text">
              {thresholds[0]}% to &lt;{thresholds[1]}%
            </span>,
          ],
          ['High', <span className="high-text">{thresholds[1]}% and up</span>],
        ]}
      />
      <div className="row">
        <label>
          Medium starts at (%)
          <input
            type="number"
            min="1"
            max="98"
            required
            value={medium}
            onChange={(e) => lower(e.target.value)}
          />
        </label>
        <label>
          High starts at (%)
          <input
            type="number"
            min="2"
            max="99"
            required
            value={high}
            onChange={(e) => upper(e.target.value)}
          />
        </label>
      </div>
      <ErrorText
        error={!valid ? 'Medium must be lower than High. Use whole percentages between 1 and 99.' : t.error}
      />
      <div className="row">
        <button className="primary" disabled={t.busy || !valid} onClick={() => save(+medium, +high)}>
          Save thresholds
        </button>
        <button disabled={t.busy} onClick={() => save(30, 60)}>
          Restore Defaults
        </button>
      </div>
    </Panel>
  )
}
