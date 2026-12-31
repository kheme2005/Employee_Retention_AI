// Calendar days belong to the reviewer's device. Persisted instants are UTC unless offset.
const pad = (n) => String(n).padStart(2, '0')
export const today = (d = new Date()) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
function parse(value) {
  if (typeof value !== 'string') return null
  const legacy = value.trim().match(/^(\d\d?)\/(\d\d?)\/(\d{4})$/)
  const raw = legacy ? legacy[3] + '-' + pad(legacy[1]) + '-' + pad(legacy[2]) : value.trim()
  const match = raw.match(
    /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)(Z|[+-]\d\d:\d\d)?)?$/,
  )
  if (!match) return null
  const day = raw.slice(0, 10),
    check = new Date(day + 'T00:00Z')
  if (!Number.isFinite(+check) || check.toISOString().slice(0, 10) !== day) return null
  if (!match[4]) return { day }
  const instant = new Date(day + 'T' + match[4] + (match[5] || 'Z'))
  return Number.isFinite(+instant) ? { day: today(instant), instant } : null
}
export const dayKey = (value) => parse(value)?.day || ''
export function displayDate(value, time = false) {
  const date = parse(value)
  if (!date) return '—'
  const [year, m, d] = date.day.split('-')
  const text = Number(d) + ' ' + month[Number(m) - 1] + ' ' + year
  if (!time || !date.instant) return text
  const h = date.instant.getHours()
  return text + ', ' + (h % 12 || 12) + ':' + pad(date.instant.getMinutes()) + (h < 12 ? ' AM' : ' PM')
}
export const stamp = (v) => displayDate(v, true)
export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'device time'
export const reviews = ['Overdue', 'Due today', 'Upcoming']
// Recording an outcome replaces (or clears) the plan's next review. Historical entries
// and plan completion dates never create additional outstanding reviews.
export function reviewState(plan, day = today()) {
  const when = dayKey(plan.follow_up)
  if (plan.archived || !when) return ''
  return when < day ? reviews[0] : when === day ? reviews[1] : reviews[2]
}
export function outstanding(plans, day = today()) {
  return Array.from(new Map(plans.map((p) => [p.id, p])).values())
    .map((p) => ({ ...p, due: dayKey(p.follow_up), review: reviewState(p, day) }))
    .filter((p) => p.review)
    .sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id)
}
export const hasLabels = (people) => people.some((p) => ['Yes', 'No'].includes(p.actual))
export const setupComplete = ({ people, has_predictions, plans }) =>
  !!(people.length && has_predictions && plans.length)
export const scoreText = (n) => Number(n).toFixed(2)
export function changePoints(s) {
  const hundredths = (o) => Number(scoreText(o.attrition_probability).replace('.', ''))
  return (hundredths(s.simulated) - hundredths(s.original)) / 100
}
export function points(s) {
  const n = changePoints(s)
  return (n > 0 ? '+' : '') + n.toFixed(2) + ' pp'
}
export function sameInputs(a, b) {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})])
  return [...keys].every((k) => a?.[k] === b?.[k])
}
export const metricText = (name, value) =>
  ['ROC-AUC', 'Average precision'].includes(name) ? value.toFixed(4) : (100 * value).toFixed(2) + '%'

// IBM HR Analytics data dictionary. Only choices accepted by the API are selectable.
const satisfaction = ['Low', 'Medium', 'High', 'Very high']
export const categories = {
  Education: ['Below college', 'College', 'Bachelor', 'Master', 'Doctor'],
  JobSatisfaction: satisfaction,
  EnvironmentSatisfaction: satisfaction,
  RelationshipSatisfaction: satisfaction,
  JobInvolvement: satisfaction,
  WorkLifeBalance: ['Bad', 'Good', 'Better', 'Best'],
  PerformanceRating: ['Low', 'Good', 'Excellent', 'Outstanding'],
}
const travel = {
  Travel_Rarely: 'Travels rarely',
  Travel_Frequently: 'Travels frequently',
  'Non-Travel': 'No business travel',
}
export function pretty(key) {
  const field = String(key)
    .replaceAll('_', ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
  const text = field.toLowerCase()
  return (
    {
      'over time': 'Overtime',
      'work life balance': 'Work-life balance',
      'years with curr manager': 'Years with current manager',
      'num companies worked': 'Previous companies',
      'percent salary hike': 'Salary increase (%)',
    }[text] || field.charAt(0).toUpperCase() + text.slice(1)
  )
}
export function readable(k, v) {
  if (v == null || v === '') return '—'
  if (k === 'BusinessTravel') return travel[v] || v
  const label = categories[k]?.[Number(v) - 1]
  return label ? v + ' — ' + label : v
}
export function pdfRows(rows) {
  const timezone = zone()
  return rows.map((row, i) =>
    i
      ? row.map((v, j) => {
          const heading = rows[0][j]
          if (
            [
              'Date',
              'Target',
              'Follow-up',
              'Next review',
              'Intervention',
              'Outcome date',
              'Saved',
            ].includes(heading)
          ) {
            const text = stamp(v)
            return text.includes(',') ? text + ' ' + timezone : text
          }
          if (heading === 'Value' && typeof v === 'number' && !['Test rows', 'Version'].includes(row[0]))
            return metricText(row[0], v)
          if (heading === 'Change (pp)' && typeof v === 'number') return (v > 0 ? '+' : '') + v.toFixed(2)
          if (['New (%)', 'Baseline (%)'].includes(heading) && typeof v === 'number') return scoreText(v)
          return v
        })
      : row,
  )
}
