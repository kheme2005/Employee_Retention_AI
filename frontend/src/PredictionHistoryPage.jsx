import { api } from './api'
import { useApiRead } from './useApi'
import ReadError from './ReadError'
import { useState } from 'react'

const formatDate = (dateValue) => {
  if (!dateValue) return 'Date unavailable'

  const value = String(dateValue)

  // Support old format: 21-12-2026 10:22:18 AM
  const oldFormat = value.match(
    /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2}) (AM|PM)$/
  )

  if (oldFormat) {
    const [, day, month, year, hour, minute, second, period] = oldFormat

    let hours = Number(hour)

    if (period === 'PM' && hours !== 12) hours += 12
    if (period === 'AM' && hours === 12) hours = 0

    return new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      hours,
      Number(minute),
      Number(second)
    ).toLocaleString()
  }

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString()
}

const formatProbability = (value) => {
  const number = Number(value)
  return Number.isFinite(number) ? `${number.toFixed(2)}%` : '—'
}

const formatLabel = (key) => {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, char => char.toUpperCase())
}

const escapeCSV = (value) => {
  const raw = String(value ?? '')
  const text = /^\s*[=+@-]/.test(raw) ? "'" + raw : raw
  return `"${text.replace(/"/g, '""')}"`
}

function PredictionHistoryPage() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [error, setError] = useState('')
  const [selectedRecord, setSelectedRecord] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [clearing, setClearing] = useState(false)

  const params = new URLSearchParams({ search, prediction: filter })
  const { data, loading, error: readError, retry: loadHistory } = useApiRead(`/api/history?${params}`, 150)
  const records = data?.records || []

  const deleteRecord = async (id) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this prediction record?'
    )

    if (!confirmed) return

    try {
      setDeletingId(id)
      setError('')

      await api(`/api/history/${id}`, { method: 'DELETE' })
      loadHistory()

      if (selectedRecord?.id === id) {
        setSelectedRecord(null)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setDeletingId(null)
    }
  }

  const clearHistory = async () => {
    if (records.length === 0) return

    const confirmed = window.confirm(
      'This will clear all history for this workspace, including records hidden by filters. Continue?'
    )

    if (!confirmed) return

    try {
      setClearing(true)
      setError('')

      await api('/api/history', { method: 'DELETE' })
      loadHistory()
      setSelectedRecord(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setClearing(false)
    }
  }

  const exportCSV = () => {
    if (records.length === 0) return

    const headers = [
      'Record ID',
      'Date',
      'Department',
      'Job Role',
      'Prediction',
      'Attrition Probability',
      'Threshold',
    ]

    const rows = records.map(record => [
      record.id,
      formatDate(record.created_at || record.prediction_date),
      record.department || '',
      record.job_role || '',
      record.prediction || '',
      record.attrition_probability ?? '',
      record.threshold ?? '',
    ])

    const csvContent = [
      headers.map(escapeCSV).join(','),
      ...rows.map(row => row.map(escapeCSV).join(',')),
    ].join('\n')

    const blob = new Blob(
      ['\uFEFF' + csvContent],
      { type: 'text/csv;charset=utf-8;' }
    )

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'employee_prediction_history.csv'

    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    URL.revokeObjectURL(url)
  }

  const leaving = records.filter(
    record => record.prediction === 'Likely to Leave'
  ).length

  const staying = records.filter(
    record => record.prediction === 'Likely to Stay'
  ).length

  const selectedEmployeeData =
    selectedRecord?.employee_data &&
    typeof selectedRecord.employee_data === 'object'
      ? selectedRecord.employee_data
      : {}

  const employeeFields = Object.entries(selectedEmployeeData)

  return (
    <div className="history-page">

      {/* PAGE HEADER */}

      <div className="analytics-intro">
        <div>
          <p className="eyebrow">WORKFORCE INTELLIGENCE</p>
          <h2>Prediction History</h2>
          <p>
            Review and export predictions saved in this workspace. Use fictional data only.
          </p>
        </div>

        <div className="history-actions">
          <button
            className="history-refresh"
            onClick={() => { setError(''); loadHistory() }}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : '↻ Refresh'}
          </button>

          <button
            className="history-export"
            onClick={exportCSV}
            disabled={records.length === 0}
          >
            ↓ Export CSV
          </button>

          <button
            className="history-clear"
            onClick={clearHistory}
            disabled={clearing || records.length === 0}
          >
            {clearing ? 'Clearing...' : 'Clear All'}
          </button>
        </div>
      </div>

      {/* SUMMARY CARDS */}

      <div className="history-summary">

        <div className="panel history-stat">
          <div className="history-stat-top">
            <span>Total Predictions</span>
            <span className="history-stat-icon purple">▤</span>
          </div>
          <h2>{data ? records.length : '--'}</h2>
          <small>Records matching current filters</small>
        </div>

        <div className="panel history-stat">
          <div className="history-stat-top">
            <span>Likely to Leave</span>
            <span className="history-stat-icon red">↗</span>
          </div>
          <h2 className="red-text">{data ? leaving : '--'}</h2>
          <small>Predicted attrition cases</small>
        </div>

        <div className="panel history-stat">
          <div className="history-stat-top">
            <span>Likely to Stay</span>
            <span className="history-stat-icon green">✓</span>
          </div>
          <h2 className="green-text">{data ? staying : '--'}</h2>
          <small>Predicted retention cases</small>
        </div>

      </div>

      {/* HISTORY TABLE */}

      <div className="panel history-panel">

        <div className="history-panel-heading">
          <div>
            <h3>Prediction Records</h3>
            <p>Search and manage your prediction activity.</p>
          </div>

          <span className="history-record-count">
            {data ? records.length : '--'} records
          </span>
        </div>

        {/* SEARCH AND FILTER */}

        <div className="history-toolbar">

          <div className="history-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search department or job role..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <select
            value={filter}
            onChange={event => setFilter(event.target.value)}
          >
            <option value="All">All Predictions</option>
            <option value="Likely to Leave">Likely to Leave</option>
            <option value="Likely to Stay">Likely to Stay</option>
          </select>

        </div>

        <ReadError title="Unable to load history" error={readError} retry={loadHistory} />
        {error && (
          <div className="history-error">
            <span>{error}</span>
            <button onClick={() => { setError(''); loadHistory() }}>Refresh history</button>
          </div>
        )}

        {readError ? null : loading ? (

          <div className="history-loading">
            <div className="history-spinner"></div>
            <p>Loading prediction history...</p>
          </div>

        ) : records.length === 0 ? (

          <div className="history-empty">
            <div className="history-empty-icon">▤</div>
            <h3>No prediction records found</h3>
            <p>
              {search || filter !== 'All'
                ? 'Try changing your search or filter.'
                : 'Generate an employee prediction to see it here.'}
            </p>
            {(search || filter !== 'All') && (
              <button
                onClick={() => {
                  setSearch('')
                  setFilter('All')
                }}
              >
                Clear Filters
              </button>
            )}
          </div>

        ) : (

          <div className="history-table-wrap">

            <table className="history-table">

              <thead>
                <tr>
                  <th>DATE</th>
                  <th>DEPARTMENT</th>
                  <th>JOB ROLE</th>
                  <th>PREDICTION</th>
                  <th>PROBABILITY</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {records.map(record => (

                  <tr key={record.id}>

                    <td className="history-date">
                      {formatDate(
                        record.created_at || record.prediction_date
                      )}
                    </td>

                    <td>{record.department || '—'}</td>

                    <td>{record.job_role || '—'}</td>

                    <td>
                      <span className={
                        record.prediction === 'Likely to Leave'
                          ? 'history-risk'
                          : 'history-stay'
                      }>
                        {record.prediction || 'Unavailable'}
                      </span>
                    </td>

                    <td className="history-probability">
                      {formatProbability(record.attrition_probability)}
                    </td>

                    <td>
                      <div className="history-row-actions">

                        <button
                          className="history-view"
                          onClick={() => setSelectedRecord(record)}
                        >
                          View
                        </button>

                        <button
                          className="history-delete"
                          onClick={() => deleteRecord(record.id)}
                          disabled={deletingId === record.id}
                        >
                          {deletingId === record.id ? '...' : 'Delete'}
                        </button>

                      </div>
                    </td>

                  </tr>

                ))}
              </tbody>

            </table>

          </div>
        )}

        <div className="history-footer">
          <p>
            Showing {records.length} matching prediction
            {records.length === 1 ? '' : 's'}
          </p>

          <p className="history-disclaimer">
            AI predictions are estimates and should not be used alone
            to make employment decisions.
          </p>
        </div>

      </div>

      {/* EMPLOYEE DETAILS MODAL */}

      {selectedRecord && (

        <div
          className="history-modal-overlay"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className="history-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-modal-title"
            onClick={event => event.stopPropagation()}
          >

            <div className="history-modal-header">
              <div>
                <p className="eyebrow">PREDICTION DETAILS</p>
                <h3 id="history-modal-title">Employee Record</h3>
                <p>Record #{selectedRecord.id}</p>
              </div>

              <button
                className="history-modal-close"
                onClick={() => setSelectedRecord(null)}
                aria-label="Close employee details"
              >
                ×
              </button>
            </div>

            <div className="history-modal-result">
              <div>
                <span>Prediction</span>
                <strong className={
                  selectedRecord.prediction === 'Likely to Leave'
                    ? 'red-text'
                    : 'green-text'
                }>
                  {selectedRecord.prediction || 'Unavailable'}
                </strong>
              </div>

              <div>
                <span>Attrition Probability</span>
                <strong>
                  {formatProbability(selectedRecord.attrition_probability)}
                </strong>
              </div>

              <div>
                <span>Decision Threshold</span>
                <strong>
                  {selectedRecord.threshold ?? 60}%
                </strong>
              </div>
            </div>

            <div className="history-modal-meta">
              <div>
                <span>Date</span>
                <strong>
                  {formatDate(
                    selectedRecord.created_at ||
                    selectedRecord.prediction_date
                  )}
                </strong>
              </div>

              <div>
                <span>Department</span>
                <strong>{selectedRecord.department || 'Unavailable'}</strong>
              </div>

              <div>
                <span>Job Role</span>
                <strong>{selectedRecord.job_role || 'Unavailable'}</strong>
              </div>
            </div>

            <div className="history-employee-details">
              <h4>Employee Information</h4>

              {employeeFields.length === 0 ? (

                <p className="history-no-details">
                  Employee details are unavailable for this record.
                  This can happen with older predictions saved before
                  employee information was stored.
                </p>

              ) : (

                <div className="history-details-grid">
                  {employeeFields.map(([key, value]) => (
                    <div className="history-detail-item" key={key}>
                      <span>{formatLabel(key)}</span>
                      <strong>{String(value ?? '—')}</strong>
                    </div>
                  ))}
                </div>

              )}
            </div>

            <div className="history-modal-footer">
              <button
                onClick={() => setSelectedRecord(null)}
              >
                Close
              </button>
            </div>

          </div>
        </div>

      )}

    </div>
  )
}

export default PredictionHistoryPage
