import test from 'node:test'
import process from 'node:process'
import assert from 'node:assert/strict'
import {
  today,
  displayDate,
  stamp,
  dayKey,
  outstanding,
  reviewState,
  points,
  changePoints,
  sameInputs,
  readable,
  pretty,
  hasLabels,
  setupComplete,
  metricText,
  pdfRows,
} from '../src/presentation.js'

test('Local midnight, offset timestamps, legacy days and invalid values', () => {
  const tz = process.env.TZ
  try {
    process.env.TZ = 'Asia/Kolkata'
    assert.equal(today(new Date('2026-12-25T18:29:59Z')), '2026-12-25')
    assert.equal(dayKey('2026-12-25T18:30:00Z'), '2026-12-26')
    assert.equal(stamp('2026-12-26T02:18:00+00:00'), '26 Dec 2026, 7:48 AM')
    process.env.TZ = 'America/Los_Angeles'
    assert.equal(dayKey('2026-12-26T02:18:00Z'), '2026-12-25')
    assert.equal(displayDate('2026-12-26'), '26 Dec 2026')
    assert.equal(stamp('12/26/2026'), '26 Dec 2026')
    for (const v of [null, '', 'bogus', '2026-02-29', '2026-02-31T05:00Z'])
      assert.equal(displayDate(v), '—')
  } finally {
    if (tz) process.env.TZ = tz
    else delete process.env.TZ
  }
})
test('One outstanding review per active plan, independent of target and plan completion', () => {
  const day = '2026-12-31'
  const plan = { id: 1, status: 'Completed', target_date: '2026-12-11', follow_up: '2026-12-27' }
  const rows = outstanding(
    [
      plan,
      plan,
      { id: 3, follow_up: '2027-01-02' },
      { id: 2, follow_up: day },
      { id: 4, target_date: day },
      { ...plan, id: 5, archived: 1 },
      { ...plan, id: 6, follow_up: null },
    ],
    day,
  )
  assert.deepEqual(
    rows.map((x) => x.review),
    ['Overdue', 'Due today', 'Upcoming'],
  )
  assert.equal(reviewState(plan, '2026-12-27'), 'Due today')
  assert.equal(reviewState(plan, '2026-12-26'), 'Upcoming')
  assert.equal(reviewState({ ...plan, follow_up: 'invalid' }, day), '')
})
test('Changes are differences of displayed values, unchanged simulations have no signed zero', () => {
  for (const [a, b, n, label] of [
    [52.46, 68.62, 16.16, '+16.16 pp'],
    [52.46, 64.21, 11.75, '+11.75 pp'],
    [68.62, 52.46, -16.16, '-16.16 pp'],
    [52.461, 52.46, 0, '0.00 pp'],
    [0, 0, 0, '0.00 pp'],
  ]) {
    const row = {
      original: { attrition_probability: a },
      simulated: { attrition_probability: b },
      difference: 999,
    }
    assert.equal(changePoints(row), n)
    assert.equal(points(row), label)
    assert.equal(row.difference, 999)
  }
  assert.ok(sameInputs({ a: 1, b: 2 }, { b: 2, a: 1 }))
  assert.ok(!sameInputs({ a: 1 }, { a: 2 }))
})
test('Verified labels are display only', () => {
  const raw = Object.freeze({
    Education: 3,
    WorkLifeBalance: 2,
    PerformanceRating: 4,
    JobSatisfaction: 1,
    StockOptionLevel: 2,
  })
  assert.deepEqual(
    Object.entries(raw).map(([k, v]) => readable(k, v)),
    ['3 — Bachelor', '2 — Good', '4 — Outstanding', '1 — Low', 2],
  )
  assert.equal(readable('BusinessTravel', 'Travel_Rarely'), 'Travels rarely')
  assert.equal(pretty('WorkLifeBalance'), 'Work-life balance')
  assert.equal(pretty('OverTime'), 'Overtime')
  assert.equal(pretty('MonthlyIncome'), 'Monthly income')
})
test('KPI eligibility and setup require real data', () => {
  assert.equal(hasLabels([{ actual: null }]), false)
  assert.equal(hasLabels([{ actual: 'No' }]), true)
  const state = { people: [{}], plans: [{}], has_predictions: true }
  assert.ok(setupComplete(state))
  for (const absent of [{ people: [] }, { plans: [] }, { has_predictions: false }])
    assert.ok(!setupComplete({ ...state, ...absent }))
})
test('Metric and PDF display leave the source rows intact', () => {
  assert.equal(metricText('Accuracy', 0.8095238), '80.95%')
  assert.equal(metricText('ROC-AUC', 0.80036), '0.8004')
  assert.equal(metricText('Average precision', 0.5698), '0.5698')
  const data = [
    ['Date', 'Change (pp)', 'Employee'],
    ['2026-12-26', 16.16, '2026-12-26'],
  ]
  assert.deepEqual(pdfRows(data)[1], ['26 Dec 2026', '+16.16', '2026-12-26'])
  assert.equal(data[1][1], 16.16)
  const review = pdfRows([['Next review','Saved'], ['2026-12-26','2026-12-26T12:30:00Z']])
  assert.equal(review[1][0], '26 Dec 2026')
  assert.ok(review[1][1].endsWith(Intl.DateTimeFormat().resolvedOptions().timeZone))
})
