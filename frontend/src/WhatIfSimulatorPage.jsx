import { sameInputs, points, scoreText, readable, stamp, categories } from './presentation'
import { useState, useRef, useEffect } from 'react'
import { RotateCcw } from 'lucide-react'
import { useWork, useTask, post, pretty, label, scenarioRows } from './work'
import { PersonSelect, Panel, Badge, Empty, Confirm, Exports, ErrorText } from './Kit'
import { Bars } from './Charts'
function Comparison({ person, initial }) {
  const { signed, refresh } = useWork(),
    base = person.employee_data,
    t = useTask()
  const [edits, set] = useState(initial?.changes || {}),
    [name, rename] = useState(initial?.name || 'Scenario 1'),
    [list, update] = useState(initial ? [initial] : [])
  const revision = useRef(0)
  useEffect(
    () => () => {
      revision.current++
    },
    [],
  )
  const matching = list.find((s) => s.name === name.trim())
  const current = matching || list.at(-1)
  const dirty =
    !!current && (!matching || !sameInputs({ ...base, ...current.changes }, { ...base, ...edits }))
  function modify(values) {
    revision.current++
    set(values)
  }
  const controls = {
    MonthlyIncome: [0, Math.max(base.MonthlyIncome * 2, 1)],
    JobSatisfaction: [1, 4],
    WorkLifeBalance: [1, 4],
    EnvironmentSatisfaction: [1, 4],
    TrainingTimesLastYear: [0, Math.max(12, base.TrainingTimesLastYear)],
    YearsSinceLastPromotion: [0, base.YearsAtCompany],
    OverTime: null,
  }
  function change(k, v) {
    const next = { ...edits, [k]: v }
    if (v === base[k]) delete next[k]
    modify(next)
  }
  function run(save) {
    t.run(async () => {
      const request = ++revision.current
      const result = await post('/api/work/scenario', {
        employee_data: base,
        person_id: signed ? person.id : null,
        changes: edits,
        name: name.trim(),
        save,
        request_id: crypto.randomUUID(),
      })
      if (request === revision.current)
        update((old) => [...old.filter((s) => s.name !== result.name), result])
      if (save) refresh('Scenario saved')
    })
  }
  const full = list.length === 3 && !list.some((s) => s.name === name.trim())
  return (
    <>
      <Panel
        title={label(person) + ' · ' + base.JobRole}
        tools={
          <button onClick={() => modify({})}>
            <RotateCcw />
            Reset scenario
          </button>
        }
      >
        <div className="grid fields">
          {Object.entries(controls).map(([k, range]) => (
            <div className={'control ' + (k in edits ? 'modified' : '')} key={k}>
              <label>
                {pretty(k)}
                {categories[k] ? (
                  <select value={edits[k] ?? base[k]} onChange={(e) => change(k, +e.target.value)}>
                    {categories[k].map((v, i) => (
                      <option key={v} value={i + 1}>
                        {readable(k, i + 1)}
                      </option>
                    ))}
                  </select>
                ) : range ? (
                  <>
                    <input
                      aria-label={pretty(k) + ' slider'}
                      type="range"
                      min={range[0]}
                      max={range[1]}
                      value={edits[k] ?? base[k]}
                      onChange={(e) => change(k, +e.target.value)}
                    />
                    <input
                      aria-label={pretty(k) + ' value'}
                      type="number"
                      min={range[0]}
                      max={range[1]}
                      value={edits[k] ?? base[k]}
                      onChange={(e) => change(k, +e.target.value)}
                    />
                  </>
                ) : (
                  <select
                    aria-label={pretty(k)}
                    value={edits[k] ?? base[k]}
                    onChange={(e) => change(k, e.target.value)}
                  >
                    <option>No</option>
                    <option>Yes</option>
                  </select>
                )}
              </label>
              <button className="link" onClick={() => change(k, base[k])}>
                Original · {readable(k, base[k])} <RotateCcw />
              </button>
            </div>
          ))}
        </div>
        <div className="row">
          <input
            aria-label="Scenario name"
            maxLength={80}
            value={name}
            onChange={(e) => {
              revision.current++
              rename(e.target.value)
            }}
          />
          <button
            className={'primary sim-run-button' + (dirty ? ' recalculate' : '')}
            disabled={full || t.busy || !name.trim()}
            onClick={() => run(false)}
          >
            Compare scenario
          </button>
          {signed && (
            <button disabled={dirty || full || t.busy || !name.trim()} onClick={() => run(true)}>
              Save privately
            </button>
          )}
        </div>
        <small>
          Change the name to add another comparison. Up to three scenarios. Reusing a name replaces its
          comparison.
        </small>
        {dirty && (
          <p role="status" className="dirty">
            Inputs changed. Recalculate to update results.
          </p>
        )}
        <ErrorText error={t.error} />
      </Panel>
      {!!list.length && (
        <>
          <Bars
            title={dirty ? 'Previously calculated probabilities (%)' : 'Estimated probability (%)'}
            decimals={2}
            disableDownload={dirty}
            axis={100}
            data={[
              ['Original', list[0].original.attrition_probability],
              ...list.map((s) => [s.name, s.simulated.attrition_probability, null, s.simulated.risk_level]),
            ]}
          />
          <div className="grid trio">
            {list.map((s) => (
              <Panel title={dirty && s === current ? 'Previous · ' + s.name : s.name} key={s.name}>
                <p>
                  {scoreText(s.original.attrition_probability)}% →{' '}
                  {scoreText(s.simulated.attrition_probability)}%
                </p>
                <div className="row">
                  <Badge value={s.original.risk_level} /> → <Badge value={s.simulated.risk_level} />
                </div>
                <strong className="scenario-delta" title="Change in percentage points">
                  {points(s)}
                </strong>
                {Object.entries(s.changes).map(([k, v]) => (
                  <small key={k}>
                    {pretty(k)} · {readable(k, v)}
                  </small>
                ))}
                <button onClick={() => update(list.filter((x) => x !== s))}>Remove comparison</button>
              </Panel>
            ))}
          </div>
          <small>Change in percentage points (pp) is calculated from the two displayed scores.</small>
          <Exports title="Scenario comparison" rows={scenarioRows(list)} disabled={dirty} />
        </>
      )}
    </>
  )
}
export default function WhatIfSimulatorPage() {
  const { target, people, scenarios, refresh, signed } = useWork(),
    [person, set] = useState(target || people[0]),
    [initial, load] = useState(null),
    [version, reset] = useState(0)
  return (
    <>
      <p>
        Hypothetical model behaviour only. Changes leave employee records intact and cannot guarantee
        retention.
      </p>
      <PersonSelect
        value={person}
        set={(p) => {
          set(p)
          load(null)
          reset((v) => v + 1)
        }}
      />
      {person ? (
        <Comparison key={version} person={person} initial={initial} />
      ) : (
        <Empty>Select an employee or open a manual prediction.</Empty>
      )}
      {signed && (
        <Panel title="Saved scenarios">
          {scenarios.map((s) => (
            <div className="line" key={s.id}>
              <b>{s.name}</b>
              {stamp(s.created)} · {scoreText(s.original.attrition_probability)}% →{' '}
              {scoreText(s.simulated.attrition_probability)}% ({points(s)})
              <button
                onClick={() => {
                  const p = people.find((p) => p.id === s.person_id)
                  set({
                    ...p,
                    employee_data: s.employee_data,
                    id: sameInputs(p?.employee_data, s.employee_data) ? p?.id : undefined,
                  })
                  load(s)
                  reset((v) => v + 1)
                }}
              >
                Load
              </button>
              <Confirm
                title="Delete scenario?"
                action={async () => {
                  await post('/api/work/scenario/' + s.id, null, 'DELETE')
                  refresh('Scenario deleted')
                }}
              >
                Delete
              </Confirm>
            </div>
          ))}
          {!scenarios.length && <Empty>No saved scenarios</Empty>}
        </Panel>
      )}
    </>
  )
}
