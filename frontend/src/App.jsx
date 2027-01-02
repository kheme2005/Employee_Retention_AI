import { dayKey, displayDate, outstanding, stamp, zone } from './presentation'
import { Component, lazy, Suspense, useState, useEffect, useRef } from 'react'
import {
  LayoutDashboard,
  BookOpen,
  CalendarRange,
  ClipboardList,
  Users,
  FileUp,
  ChartColumnBig,
  ScanLine,
  ShieldAlert,
  SlidersHorizontal,
  BrainCircuit,
  ChartSpline,
  ListChecks,
  Target,
  History,
  FileBarChart,
  Settings,
  UserCircle,
  Layers,
  Menu,
  Bell,
  Moon,
  Sun,
  PanelLeft,
  Search,
  ChevronDown,
  Check,
  ArrowRight,
} from 'lucide-react'
import { api, currentSession } from './api'
import { useConnection, useApiRead } from './useApi'
import { Context, useWork, post, useTask, label, matches, today } from './work'
import { Panel, ErrorText, Loading, Empty, ReviewBadge } from './Kit'
import WorkspaceDialog from './WorkspaceDialog'
import './App.css'
import { Welcome, Guide, Trends, Activity, Thresholds } from './Review'
const Public = lazy(() => import('./Public'))
const Methods = lazy(() => import('./Auth').then((m) => ({ default: m.Methods })))
const PredictionHistoryPage = lazy(() => import('./PredictionHistoryPage'))
const RiskAnalyticsPage = lazy(() => import('./RiskAnalyticsPage'))
const ModelInsightsPage = lazy(() => import('./ModelInsightsPage'))
const RetentionPlansPage = lazy(() => import('./RetentionPlansPage'))
const WhatIfSimulatorPage = lazy(() => import('./WhatIfSimulatorPage'))
const EmployeeAnalyticsPage = lazy(() => import('./EmployeeAnalyticsPage'))

const Overview = lazy(() => import('./Overview'))
const Employees = lazy(() => import('./Employees'))
const Profile = lazy(() => import('./Employees').then((m) => ({ default: m.Profile })))
const ImportPage = lazy(() => import('./ImportPage'))
const Predictions = lazy(() => import('./Predictions'))
const Performance = lazy(() => import('./Performance'))
const PlanForm = lazy(() => import('./PlanForm'))
const Outcomes = lazy(() => import('./Outcomes'))
const Reports = lazy(() => import('./Reports'))
const groups = {
  Workspace: [
    ['Overview', LayoutDashboard, Overview],
    ['Employees', Users, Employees],
    ['Import & Bulk Prediction', FileUp, ImportPage],
    ['Employee Analytics', ChartColumnBig, EmployeeAnalyticsPage],
  ],
  'AI Intelligence': [
    ['Predictions', ScanLine, Predictions],
    ['Risk Analytics', ShieldAlert, RiskAnalyticsPage],
    ['What-If Simulator', SlidersHorizontal, WhatIfSimulatorPage],
    ['Model Insights', BrainCircuit, ModelInsightsPage],
    ['Model Performance', ChartSpline, Performance],
  ],
  Retention: [
    ['Retention Plans', ListChecks, RetentionPlansPage],
    ['Retention Outcomes', Target, Outcomes],
  ],
  Reporting: [
    ['Prediction History', History, PredictionHistoryPage],
    ['Historical Analytics', CalendarRange, Trends],
    ['Activity Log', ClipboardList, Activity],
    ['Reports & Exports', FileBarChart, Reports],
  ],
  Account: [
    ['Workspace Settings', Settings, SettingsPage],
    ['My Account', UserCircle, SettingsPage],
    ['Getting Started', BookOpen, Guide],
  ],
}
const pages = Object.values(groups).flat()
const slug = (name) => name.toLowerCase().replaceAll(' & ', '-').replaceAll(' ', '-')
const currentPage = () => pages.find(([n]) => slug(n) === location.hash.slice(1))?.[0] || 'Overview'
function pref(k, v) {
  try {
    if (v !== undefined) localStorage.setItem('retainai.' + k, v)
    return localStorage.getItem('retainai.' + k)
  } catch {
    return null
  }
}
function lockedOnReload() {
  try {
    return sessionStorage.getItem('retainai.private') === 'yes'
  } catch {
    return false
  }
}

// A previously opened tab can refer to a chunk replaced by a later release.
class PageBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="api-notice api-error" role="alert">
        <p>This page could not load. Check your connection and reload to get the latest version.</p>
        <button onClick={() => location.reload()}>Reload page</button>
      </div>
    )
  }
}

export default function App() {
  const [session, sign] = useState(currentSession),
    [locked, lock] = useState(() => !session && lockedOnReload()),
    [account, show] = useState(false)
  const [dark, theme] = useState(() => pref('theme') !== 'light'),
    [small, collapse] = useState(() => pref('rail') === '1')
  const { status, check } = useConnection()
  const [route, routeTo] = useState(location.hash)
  useEffect(() => {
    function navigate() {
      routeTo(location.hash)
      show(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  function toggle() {
    theme(!dark)
    pref('theme', dark ? 'light' : 'dark')
  }
  const isPublic =
    locked ||
    (!session &&
      [
        '',
        '#home',
        '#sign-in',
        '#register',
        '#forgot-password',
        '#verify-email',
        '#reset-password',
      ].includes(route))
  function guest() {
    close()
    location.assign('#overview')
  }
  useEffect(() => {
    function update() {
      const token = currentSession()
      sign(token)
      lock(!token)
      show(false)
      try {
        sessionStorage.setItem('retainai.private', token ? 'yes' : 'no')
      } catch {
        /* optional */
      }
    }
    window.addEventListener('workspacechange', update)
    return () => window.removeEventListener('workspacechange', update)
  }, [])
  function close() {
    show(false)
    lock(false)
    if (!currentSession())
      try {
        sessionStorage.removeItem('retainai.private')
      } catch {
        /* optional */
      }
  }
  return (
    <div
      className={'app ' + (dark ? 'dark' : 'light') + (small ? ' compact' : '')}
      data-connection={status}
    >
      {isPublic ? (
        <Suspense fallback={<Loading />}>
          <Public dark={dark} toggle={toggle} route={route} expired={locked} guest={guest} />
        </Suspense>
      ) : (
        <Workspace
          key={session || 'demo'}
          signed={!!session}
          account={() => show(true)}
          {...{ status, check, dark, small }}
          toggle={() => {
            theme(!dark)
            pref('theme', dark ? 'light' : 'dark')
          }}
          shrink={() => {
            collapse(!small)
            pref('rail', small ? '0' : '1')
          }}
        />
      )}
      {!isPublic && account && <WorkspaceDialog signedIn={!!session} locked={locked} onClose={close} />}
    </div>
  )
}
function NavGroup({ name, active, compact, children }) {
  const key = 'navigation.' + name
  const [closed, collapse] = useState(() => pref(key) === 'closed')
  const [wasActive, remember] = useState(active)
  const [override, allow] = useState(false)
  if (wasActive !== active) {
    remember(active)
    allow(false)
  }
  const expanded = compact || !closed || (active && !override)
  return (
    <div>
      <button
        className="section-toggle"
        aria-expanded={expanded}
        onClick={() => {
          collapse(expanded)
          allow(true)
          pref(key, expanded ? 'closed' : 'open')
        }}
      >
        {name}
        <ChevronDown />
      </button>
      {expanded && children}
    </div>
  )
}
function Workspace({ signed, account, status, check, dark, small, toggle, shrink }) {
  const [page, set] = useState(currentPage),
    [drawer, open] = useState(false),
    [pop, menu] = useState(''),
    [profile, view] = useState(null),
    [plan, create] = useState(null),
    [target, select] = useState(null)
  const [toast, say] = useState(''),
    [failures, record] = useState([]),
    timer = useRef(),
    nav = useRef()
  const work = useApiRead('/api/work'),
    plans = useApiRead('/api/retention-plans')
  const [updated, update] = useState({}),
    revision = useRef(0)
  const data = updated.data || work.data,
    items = updated.plans || plans.data?.plans || []
  const people = data?.people.filter((p) => !p.archived) || []
  const name = data?.settings.label || (signed ? 'Private workspace' : 'Browser demo')
  function notify(message, error = false) {
    say(message)
    if (error) record((old) => [message, ...old].slice(0, 5))
    clearTimeout(timer.current)
    timer.current = setTimeout(() => say(''), 4800)
  }
  async function refresh(message) {
    const id = ++revision.current
    if (message) notify(message)
    try {
      const [data, plans] = await Promise.all([api('/api/work'), api('/api/retention-plans')])
      if (id === revision.current) update({ data, plans: plans.plans })
    } catch {
      notify('Refresh failed. Reload before making another change.', true)
    }
  }
  function go(name, person = null) {
    menu('')
    view(null)
    create(null)
    select(person)
    set(name)
    open(false)
    location.assign('#' + slug(name))
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    function change() {
      if (currentPage() !== page) select(null)
      set(currentPage())
      view(null)
      create(null)
      open(false)
      menu('')
      window.scrollTo(0, 0)
    }
    function escape(e) {
      if (e.key === 'Escape') {
        menu('')
        open(false)
      }
    }
    function wide() {
      if (window.innerWidth > 1000) open(false)
    }
    window.addEventListener('resize', wide)
    function outside(e) {
      if (!e.target.closest('.popover,.trigger,.search')) menu('')
    }
    window.addEventListener('hashchange', change)
    window.addEventListener('keydown', escape)
    document.addEventListener('click', outside)
    return () => {
      window.removeEventListener('resize', wide)
      window.removeEventListener('hashchange', change)
      window.removeEventListener('keydown', escape)
      document.removeEventListener('click', outside)
    }
  }, [page])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (drawer) nav.current.querySelector('button').focus()
  }, [drawer])
  const group = Object.keys(groups).find((k) => groups[k].some(([n]) => n === page)),
    Page = pages.find(([n]) => page === n)[2]
  const [day, setDay] = useState(today)
  useEffect(() => {
    let handle
    function sync() {
      clearTimeout(handle)
      const now = new Date()
      setDay(today(now))
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      handle = setTimeout(sync, Math.min(60000, midnight - now + 100))
    }
    sync()
    window.addEventListener('focus', sync)
    return () => {
      clearTimeout(handle)
      window.removeEventListener('focus', sync)
    }
  }, [])
  const due = outstanding(items, day)
  const alerts = [
    ...failures.map((m) => [m, page, true]),
    ...due
      .filter((p) => (Date.parse(p.due) - Date.parse(day)) / 86400000 <= 7)
      .map((p) => [
        'Plan #' + p.id + ' · ' + displayDate(p.due),
        'Retention Plans',
        p.updated_at > (data?.settings.seen || '') || day > dayKey(data?.settings.seen),
        p,
      ]),
    ...(data?.imports || []).map((i) => [
      i.count + ' imported · ' + stamp(i.created),
      'Import & Bulk Prediction',
      i.created > (data.settings.seen || ''),
    ]),
  ]
  const ctx = {
    ...data,
    name,
    signed,
    profileLabel: signed ? 'Active profiles' : 'Benchmark profiles',
    account,
    refresh,
    people,
    all: data?.people || [],
    plans: items,
    due,
    day,
    go,
    page,
    target,
    view,
    create,
    notify,
  }
  const flip = (k) => menu(pop === k ? '' : k)
  return (
    <Context.Provider value={ctx}>
      {drawer && <button className="veil" aria-label="Close navigation" onClick={() => open(false)} />}
      <aside ref={nav} className={drawer ? 'open' : ''} aria-label="Main navigation">
        <div className="brand">
          <span>
            <Layers />
          </span>
          <b>
            Retain<strong>AI</strong>
          </b>
          <button
            className="icon"
            title="Toggle sidebar"
            aria-label={drawer ? 'Close navigation' : small ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => {
              if (!drawer) shrink()
              open(false)
            }}
          >
            <PanelLeft />
          </button>
        </div>
        <nav aria-label="Dashboard sections">
          {Object.entries(groups).map(([k, list]) => (
            <NavGroup key={k} name={k} active={group === k} compact={small && !drawer}>
              {list.map(([n, Icon]) => (
                <a
                  key={n}
                  href={'#' + slug(n)}
                  title={n}
                  aria-label={n}
                  aria-current={page === n ? 'page' : undefined}
                  className="nav-item"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey) {
                      e.preventDefault()
                      go(n)
                    }
                  }}
                >
                  <Icon />
                  <span>{n}</span>
                </a>
              ))}
            </NavGroup>
          ))}
        </nav>
        <button className="who" title="Workspace account" aria-label="Workspace account" onClick={account}>
          <UserCircle />
          <span>
            {signed ? 'Private account' : 'Demo workspace'}
            <small>{signed ? 'Private access' : 'Benchmark data'}</small>
          </span>
          <ChevronDown />
        </button>
      </aside>
      <div className="body" inert={drawer}>
        <div className="top">
          <button
            className="mobile"
            aria-label="Open navigation"
            aria-expanded={drawer}
            onClick={() => open(true)}
          >
            <Menu />
          </button>
          <button className="workspace" aria-label="Switch workspace" onClick={account}>
            <Layers />
            <span>{name}</span>
            <ChevronDown />
          </button>
          <SearchBox active={pop === 'search'} menu={menu} />
          <button
            title="Check backend connection"
            aria-label={'Backend ' + status}
            className="connection"
            disabled={status === 'Connecting' || status === 'Checking'}
            onClick={check}
          >
            <i />
            {status}
          </button>
          <button
            className="icon theme-button"
            title="Switch theme"
            aria-label="Switch theme"
            onClick={toggle}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button className="icon trigger bell" aria-label="Notifications" onClick={() => flip('alerts')}>
            <Bell />
            {alerts.some((a) => a[2]) && <i />}
          </button>
          <button className="top-avatar trigger" aria-label="Profile menu" onClick={() => flip('profile')}>
            <UserCircle />
          </button>
          {pop === 'profile' && (
            <div className="popover">
              <b>{name}</b>
              <button onClick={() => go('Getting Started')}>Getting Started</button>
              {!signed && (
                <a className="link" href="#home">
                  RetainAI home
                </a>
              )}
              <button onClick={() => go('My Account')}>My Account</button>
              <button onClick={() => go('Workspace Settings')}>Workspace Settings</button>
              <button
                onClick={() => {
                  menu('')
                  account()
                }}
              >
                {signed ? 'Sign out' : 'Sign in or create passkey'}
              </button>
            </div>
          )}
          {pop === 'alerts' && (
            <div className="popover">
              <b>Notifications</b>
              <small>Reviews through the next 7 days · {zone()}</small>
              {alerts.length ? (
                <>
                  <button
                    onClick={async () => {
                      try {
                        await post(
                          '/api/work/settings',
                          { label: data.settings.label || '', read: true },
                          'PATCH',
                        )
                        record([])
                        refresh('Marked as read')
                      } catch (e) {
                        notify(e.message, true)
                      }
                    }}
                  >
                    <Check />
                    Mark all read
                  </button>
                  {alerts.map(([m, n, , review], i) => (
                    <button key={i} onClick={() => go(n, review ? { plan: review.id } : null)}>
                      {review && <ReviewBadge state={review.review} />}
                      {m}
                    </button>
                  ))}
                </>
              ) : (
                <Empty>No recent alerts</Empty>
              )}
            </div>
          )}
        </div>
        <main>
          <div className="crumb">
            {group} <ArrowRight />
            {page}
          </div>
          <header className="title">
            <h1>{page}</h1>
            <span className="mode">{signed ? 'Private · Fictional records' : 'Demo · IBM benchmark'}</span>
          </header>
          {status === 'Connecting' && (
            <p role="status" className="api-notice">
              {data
                ? 'Waiting for RetainAI to respond… Keep this page open while the request finishes.'
                : 'Connecting to RetainAI… Startup can take a few minutes after inactivity. This page will continue automatically.'}
            </p>
          )}
          {['Offline', 'Unavailable'].includes(status) && (
            <ErrorText error={'Backend ' + status.toLowerCase()} retry={check} />
          )}
          <PageBoundary key={page}>
            <Suspense fallback={<Loading />}>
              {(!data && work.error) || (!plans.data && !updated.plans && plans.error) ? (
                <ErrorText
                  error={work.error || plans.error}
                  retry={() => {
                    work.retry()
                    plans.retry()
                  }}
                />
              ) : !data || (!plans.data && !updated.plans) ? (
                <Loading />
              ) : (
                <div className="stack enter">
                  {page === 'Overview' && <Welcome />}
                  <Page
                    key={
                      target?.id ||
                      target?.plan ||
                      target?.review ||
                      target?.status ||
                      target?.risk ||
                      (target?.add && 'add') ||
                      'start'
                    }
                  />
                </div>
              )}
              {profile && <Profile person={profile} />}
              {plan && <PlanForm initial={plan} />}
            </Suspense>
          </PageBoundary>
          <div className="footnote">
            RetainAI v1.1 · Fictional data only. Model estimates support human review.
          </div>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Context.Provider>
  )
}
function SearchBox({ active, menu }) {
  const { people, view } = useWork(),
    [q, set] = useState(''),
    [term, query] = useState(''),
    [index, focus] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => query(q), 180)
    return () => clearTimeout(t)
  }, [q])
  const list = active && term ? people.filter((p) => matches(p, term)).slice(0, 6) : []
  function pick(p) {
    if (p) {
      view(p)
      set('')
      menu('')
    }
  }
  return (
    <div className="search">
      <Search />
      <input
        value={q}
        role="combobox"
        aria-label="Search employees"
        aria-expanded={!!(active && q)}
        aria-controls="matches"
        aria-activedescendant={list[index] ? 'match' + index : undefined}
        onFocus={() => menu('search')}
        onChange={(e) => {
          set(e.target.value)
          menu('search')
          focus(0)
        }}
        placeholder="Search employees, roles or departments"
        onKeyDown={(e) => {
          if (e.key === 'Enter') pick(list[index])
          if (e.key.startsWith('Arrow') && list.length) {
            e.preventDefault()
            focus((index + (e.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length)
          }
        }}
      />
      {active && q && (
        <div className="popover" id="matches" role="listbox">
          {list.map((p, i) => (
            <button
              role="option"
              id={'match' + i}
              aria-selected={index === i}
              key={p.id}
              onClick={() => pick(p)}
            >
              {label(p)} · {p.employee_data.JobRole}
            </button>
          ))}
          {!list.length && <small>{q !== term ? 'Searching…' : 'No employees found'}</small>}
        </div>
      )}
    </div>
  )
}
function SettingsPage() {
  const { settings, name, signed, page, account, refresh } = useWork(),
    [value, set] = useState(settings.label || ''),
    t = useTask()
  return (
    <>
      <Panel title={name}>
        <p>
          {signed
            ? 'Your private workspace is separate from the browser demo. Sessions expire after 30 minutes.'
            : 'Shared browser demo. Clearing site data removes access to your saved demo work. Sign in to open a separate private workspace.'}
        </p>
        {page === 'Workspace Settings' && (
          <div className="row workspace-label">
            <label>
              Workspace label
              <input value={value} maxLength={60} onChange={(e) => set(e.target.value)} />
            </label>
            <button
              disabled={t.busy}
              onClick={() =>
                t.run(async () => {
                  await post('/api/work/settings', { label: value }, 'PATCH')
                  refresh('Settings saved')
                })
              }
            >
              Save settings
            </button>
          </div>
        )}
        <button className="primary" onClick={account}>
          {signed ? 'Switch to demo or sign out' : 'Sign in or create an account'}
        </button>
      </Panel>
      {page === 'Workspace Settings' ? <Thresholds /> : signed && <Methods />}
    </>
  )
}
