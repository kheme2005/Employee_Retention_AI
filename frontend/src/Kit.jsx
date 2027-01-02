import { useState, useEffect, useRef } from 'react'
import { X, ArrowUpDown, ChevronLeft, ChevronRight, Download, Inbox } from 'lucide-react'
import { useTask, report, useWork, label, matches } from './work'
export function Modal({ title, close, children, drawer = false }) {
  const ref = useRef()
  useEffect(() => {
    const node = ref.current
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={drawer ? 'drawer' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export function Confirm({ children, title, action, disabled }) {
  const [open, set] = useState(false),
    t = useTask()
  return (
    <>
      <button className="danger" disabled={disabled} onClick={() => set(true)}>
        {children}
      </button>
      {open && (
        <Modal title={title} close={() => set(false)}>
          <p>
            This affects the current workspace.{' '}
            {String(children).includes('Sign out')
              ? 'You will need to sign in again on each device.'
              : String(children).includes('Delete') || String(children).includes('Clear')
                ? 'Deletion cannot be undone.'
                : 'You can reverse this from the employee directory.'}
          </p>
          <div className="row">
            <button onClick={() => set(false)}>Cancel</button>
            <button
              className="danger"
              disabled={t.busy}
              onClick={() =>
                t.run(async () => {
                  await action()
                  set(false)
                })
              }
            >
              Confirm
            </button>
          </div>
          <ErrorText error={t.error} />
        </Modal>
      )}
    </>
  )
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <Inbox />
      {children || 'No matching records. Try different filters.'}
    </div>
  )
}
export function EmptyWorkforce({ onAdd }) {
  const { all, signed, go } = useWork()
  if (!signed) return <Empty>No benchmark profiles available.</Empty>
  return (
    <Empty>
      {all.length
        ? 'No active employees. You can restore archived profiles from Employees.'
        : 'No employees yet. Add a fictional employee or import a file to get started.'}
      <div className="row">
        <button type="button" className="primary" onClick={onAdd || (() => go('Employees', { add: true }))}>
          Add Employee
        </button>
        <button type="button" onClick={() => go('Import & Bulk Prediction')}>
          Import Employees
        </button>
      </div>
    </Empty>
  )
}
export function Loading() {
  return (
    <div role="status" className="skeleton">
      Loading workspace…
    </div>
  )
}
export function ErrorText({ error, retry }) {
  return error ? (
    <div role="alert" className="api-error">
      {error} {retry && <button onClick={retry}>Retry</button>}
    </div>
  ) : null
}
export function Badge({ value }) {
  return <span className={'badge ' + (value || '').split(' ')[0]}>{value || 'Unscored'}</span>
}
export function Panel({ title, tools, children, className = '' }) {
  return (
    <section className={'panel ' + className}>
      {title && (
        <header>
          <h2>{title}</h2>
          {tools}
        </header>
      )}
      {children}
    </section>
  )
}
export function Stats({ items }) {
  return (
    <div className="stats">
      {items.map(([name, value, hint, action, Icon], i) => {
        const Tag = action ? 'button' : 'div'
        return (
          <Tag className={'stat tone' + i} key={name} onClick={action}>
            <span>
              {name}
              {Icon && <Icon />}
            </span>
            <strong>{typeof value === 'number' ? value.toLocaleString() : value}</strong>
            {hint && <small>{hint}</small>}
          </Tag>
        )
      })}
    </div>
  )
}
export function Pick({ title, items, value, set, all = true, className }) {
  return (
    <select
      aria-label={title}
      title={title}
      className={className}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {all && <option value="">{title}</option>}
      {items.map((item) =>
        Array.isArray(item) ? (
          <option key={item[0]} value={item[0]}>
            {item[1]}
          </option>
        ) : (
          <option key={item}>{item}</option>
        ),
      )}
    </select>
  )
}
export function PersonSelect({ value, set }) {
  const { people } = useWork(),
    [q, search] = useState('')
  const visible = people.filter((p) => matches(p, q))
  if (!people.length) return value ? null : <EmptyWorkforce />
  return (
    <div className="row">
      <input
        aria-label="Find employee"
        placeholder="Find by name, ID or role"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <Pick
        title="Select employee"
        value={value?.id || ''}
        set={(id) => set(people.find((p) => p.id === id) || null)}
        items={visible.map((p) => [p.id, label(p) + ' · ' + p.employee_data.JobRole])}
      />
      {!visible.length && <small>No matches</small>}
    </div>
  )
}
function PdfLink({ file }) {
  const link = useRef(null)
  useEffect(() => {
    const url = URL.createObjectURL(file.blob)
    link.current.href = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return (
    <small role="status">
      PDF ready.{' '}
      <a ref={link} download={file.name}>
        Download again
      </a>
    </small>
  )
}
export function Exports({
  title,
  rows,
  filters,
  summary,
  keepPdf = false,
  disabled = false,
  formats = ['csv', 'xlsx', 'pdf'],
}) {
  const t = useTask()
  const [format, setFormat] = useState('')
  const [pdf, setPdf] = useState(null)
  const snapshot = () => JSON.stringify([title, rows, filters, summary])
  function generate(kind) {
    return t.run(async () => {
      setFormat(kind)
      if (kind === 'pdf') setPdf(null)
      const file = await report(kind, title, rows, filters, summary)
      if (keepPdf && kind === 'pdf') setPdf({ ...file, snapshot: snapshot() })
    })
  }
  return (
    <div className="row exports">
      <Download />
      {formats.map((k) => (
        <button
          type="button"
          key={k}
          disabled={disabled || t.busy || rows.length < 2}
          onClick={() => generate(k)}
        >
          {k.toUpperCase()}
        </button>
      ))}
      {t.busy && format === 'pdf' && <small role="status">Preparing PDF…</small>}
      {!disabled && pdf && pdf.snapshot === snapshot() && <PdfLink file={pdf} />}
      <ErrorText error={t.error} />
    </div>
  )
}
export function Table({ rows, columns, size = 10, className = '', empty }) {
  const [page, set] = useState(0),
    [sort, order] = useState([])
  const pages = Math.ceil(rows.length / size),
    index = Math.max(0, Math.min(page, pages - 1))
  const [col, dir] = sort,
    key = columns[col]?.[2]
  const sorted = key
    ? [...rows].sort(
        (a, b) =>
          dir * String(key(a) ?? '').localeCompare(String(key(b) ?? ''), undefined, { numeric: true }),
      )
    : rows
  if (!rows.length) return <Empty>{empty}</Empty>
  return (
    <>
      <div className="scroll" tabIndex={0}>
        <table className={className}>
          <thead>
            <tr>
              {columns.map(([name, , field], i) => (
                <th key={i} aria-sort={col === i ? (dir === 1 ? 'ascending' : 'descending') : undefined}>
                  {field ? (
                    <button
                      onClick={() => {
                        order([i, col === i ? -dir : 1])
                        set(0)
                      }}
                    >
                      {name}
                      <ArrowUpDown />
                    </button>
                  ) : (
                    name
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(index * size, (index + 1) * size).map((r, i) => (
              <tr key={r.id || i}>
                {columns.map(([, render], j) => (
                  <td key={j}>{render(r) ?? '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer>
        <small>
          {index * size + 1}–{Math.min(rows.length, (index + 1) * size)} of {rows.length.toLocaleString()}
        </small>
        {pages > 1 && (
          <div className="row">
            <button aria-label="Previous page" disabled={!index} onClick={() => set(index - 1)}>
              <ChevronLeft />
            </button>
            {index + 1} / {pages}
            <button aria-label="Next page" disabled={index + 1 >= pages} onClick={() => set(index + 1)}>
              <ChevronRight />
            </button>
          </div>
        )}
      </footer>
    </>
  )
}
export function ReviewBadge({ state }) {
  return state ? (
    <span
      className={
        'review-badge ' + (state === 'Overdue' ? 'late' : state === 'Due today' ? 'today' : 'future')
      }
    >
      {state}
    </span>
  ) : null
}
