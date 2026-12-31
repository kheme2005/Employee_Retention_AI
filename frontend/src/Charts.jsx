import { useRef, useState } from 'react'
import { Expand, Download } from 'lucide-react'
import { Panel, Modal, Empty } from './Kit'
import { pct, download } from './work'
export function Bars({
  title,
  data,
  percent = false,
  total,
  axis,
  compact = false,
  decimals,
  disableDownload = false,
  summary,
}) {
  const [open, expand] = useState(false),
    [hint, show] = useState(''),
    svg = useRef()
  const max = axis || Math.max(1, ...data.map((x) => Math.abs(x[1]))),
    height = 36 * data.length + 6
  const chart = (
    <div className="bars">
      {data.length ? (
        data.map(([name, n, d, tone], i) => {
          const value =
            decimals != null
              ? n.toFixed(decimals)
              : percent
                ? pct(n, d ?? total)
                : Number(n.toFixed(4)).toLocaleString(undefined, { maximumFractionDigits: 4 }) +
                  (d != null ? ' / ' + d : '')
          const text = name + ' · ' + value + (d != null ? ' (' + n + ' of ' + d + ')' : '')
          return (
            <div
              key={name}
              className="bar"
              title={text}
              tabIndex={0}
              onMouseEnter={() => show(text)}
              onMouseLeave={() => show('')}
              onFocus={() => show(text)}
              onBlur={() => show('')}
            >
              <span>{name}</span>
              <div>
                <i
                  className={tone || 'c' + (i % 4)}
                  style={{ width: percent ? pct(n, d ?? total) : pct(Math.abs(n), max) }}
                />
              </div>
              <b>{value}</b>
            </div>
          )
        })
      ) : (
        <Empty>No observations available</Empty>
      )}
      {hint && <output>{hint}</output>}
    </div>
  )
  function save() {
    const source = svg.current.cloneNode(true)
    source.removeAttribute('hidden')
    source.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    download(
      new Blob([new XMLSerializer().serializeToString(source)], { type: 'image/svg+xml' }),
      title + '.svg',
    )
  }
  return (
    <Panel
      title={title}
      tools={
        !compact && (
          <div className="row">
            <button className="icon" aria-label={'Expand ' + title} onClick={() => expand(true)}>
              <Expand />
            </button>
            <button
              className="icon"
              aria-label={'Download ' + title}
              disabled={disableDownload || !data.length}
              onClick={save}
            >
              <Download />
            </button>
          </div>
        )
      }
    >
      {summary && <small>{summary}</small>}
      {chart}
      <svg hidden ref={svg} width="850" height={height + 60} fontFamily="sans-serif" fontSize="14">
        <rect width="100%" height="100%" fill="white" />
        <text x="20" y="28">
          RetainAI · {title}
        </text>
        {data.map(([name, n, d], i) => (
          <g key={name} transform={'translate(20,' + (60 + i * 36) + ')'}>
            <text>{name}</text>
            <rect
              x="280"
              y="-13"
              width={430 * (percent ? n / (d ?? total) : Math.abs(n) / max)}
              height="14"
              fill="#5754da"
            />
            <text x="730">
              {decimals != null ? n.toFixed(decimals) : percent ? pct(n, d ?? total) : Number(n.toFixed(4))}
            </text>
          </g>
        ))}
      </svg>
      {open && (
        <Modal title={title} close={() => expand(false)}>
          {chart}
        </Modal>
      )}
    </Panel>
  )
}
export function Ring({ data, title }) {
  const sum = data.reduce((a, r) => a + r[1], 0)
  return (
    <Panel title={title}>
      {sum ? (
        <div className="ring">
          <svg viewBox="0 0 120 120" role="img" aria-label={title}>
            {data.map(([k, n, tone], i) => (
              <circle
                key={k}
                className={tone || 'c' + i}
                cx="60"
                cy="60"
                r="49"
                fill="none"
                pathLength="100"
                strokeWidth="14"
                transform="rotate(-90 60 60)"
                strokeDasharray={(100 * n) / sum + ' 100'}
                strokeDashoffset={(-100 * data.slice(0, i).reduce((a, x) => a + x[1], 0)) / sum}
              >
                <title>
                  {k} · {n} ({pct(n, sum)})
                </title>
              </circle>
            ))}
            <text x="60" y="60" textAnchor="middle" fontWeight="700" fill="currentColor">
              {sum.toLocaleString()}
            </text>
            <text x="60" y="74" textAnchor="middle" fontSize="8" fill="currentColor">
              Total
            </text>
          </svg>
          <div>
            {data.map(([k, n, tone], i) => (
              <div key={k} className="legend">
                <i className={tone || 'c' + i} />
                {k}
                <b>{n.toLocaleString()}</b>
                <small>{pct(n, sum)}</small>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <Empty>No observations available</Empty>
      )}
    </Panel>
  )
}
