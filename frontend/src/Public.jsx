import { useState } from 'react'
import {
  Layers,
  ArrowRight,
  ArrowUpRight,
  Sun,
  Moon,
  Users,
  BrainCircuit,
  SlidersHorizontal,
  ListChecks,
  Menu,
  X,
  ChartNoAxesCombined,
} from 'lucide-react'
import Auth from './Auth'
import { useApiRead } from './useApi'
import { ErrorText, Loading } from './Kit'
import './Public.css'

const github = 'https://github.com/kheme2005/Employee_Retention_AI'
const features = [
  [
    Users,
    'Explore the workforce',
    'Filter departments and roles, or import fictional records from Excel and CSV.',
  ],
  [
    BrainCircuit,
    'Understand each estimate',
    'Use SHAP contributions to see which inputs moved a model score up or down.',
  ],
  [
    SlidersHorizontal,
    'Compare possibilities',
    'Test up to three workplace scenarios without changing employee records.',
  ],
  [
    ListChecks,
    'Follow through',
    'Plan conversations, schedule reviews and record observed outcomes separately.',
  ],
]
const sections = [
  ['Features', 'features'],
  ['Model', 'evidence'],
  ['Technology', 'technology'],
]
function Landing() {
  const performance = useApiRead('/api/performance'),
    d = performance.data
  return (
    <>
      <section className="hero">
        <div>
          <span className="kicker">
            <ChartNoAxesCombined /> Workforce intelligence
          </span>
          <h1>
            See attrition risk.
            <br />
            <em>Plan the next conversation.</em>
          </h1>
          <p>
            Explore employee patterns, understand what shapes each estimate and track the actions your team
            takes.
          </p>
          <div className="row">
            <a className="cta" href="#overview">
              Explore Demo <ArrowRight />
            </a>
            <a className="alt" href="#register">
              Get Started
            </a>
          </div>
          <small>1,470 benchmark profiles · No sign-in needed</small>
        </div>
        <a href="#overview" className="showcase" aria-label="Explore the demo dashboard">
          <div>
            <span>
              <i /> RetainAI / Overview
            </span>
            <ArrowUpRight />
          </div>
          <img
            className="night"
            src="/overview-dark.png"
            width="1440"
            height="720"
            alt="Demo dashboard showing workforce and risk distributions"
          />
          <img
            className="day"
            src="/overview-light.png"
            width="1440"
            height="720"
            alt="Demo dashboard in light mode"
          />
        </a>
      </section>
      <section id="features" className="publicSection">
        <span className="kicker">From analysis to follow-up</span>
        <h2>One workspace for the full review</h2>
        <div className="featureGrid">
          {features.map(([Icon, title, copy]) => (
            <article key={title}>
              <Icon />
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="evidence" className="publicSection proof">
        <span className="kicker">Model performance</span>
        <h2>What the benchmark shows</h2>
        {performance.loading && <Loading />}
        <ErrorText {...performance} />
        {d && (
          <>
            <div className="evidence">
              {[
                ['ROC-AUC', d.auc],
                ['Precision', d.report[1].precision],
                ['Recall', d.report[1].recall],
                ['F1 score', d.report[1]['f1-score']],
              ].map(([k, v]) => (
                <div key={k}>
                  <b>{v.toFixed(4)}</b>
                  <small>{k}</small>
                </div>
              ))}
            </div>
            <p>
              Logistic regression · {d.test} held-out IBM benchmark rows · {d.threshold * 100}% evaluation
              threshold
            </p>
          </>
        )}
        <p>
          Benchmark results cannot establish real-world accuracy or fairness. The model uses sensitive
          attributes. Scores and simulations are advisory and cannot establish causation. Never automate
          employment decisions.
        </p>
        <a className="link" href="#model-performance">
          Explore full evaluation <ArrowRight />
        </a>
      </section>
      <section id="technology" className="publicSection">
        <span className="kicker">Technology</span>
        <h2>Built with open tools</h2>
        <div className="row">
          {[
            'React',
            'Vite',
            'Recharts',
            'FastAPI',
            'Python',
            'scikit-learn',
            'SHAP',
            'SQLite',
            'PostgreSQL',
          ].map((x) => (
            <span className="chip" key={x}>
              {x}
            </span>
          ))}
        </div>
      </section>
    </>
  )
}
export default function Public({ dark, toggle, route, expired, guest }) {
  const [open, set] = useState(false)
  const mode =
    {
      '#sign-in': 'login',
      '#register': 'register',
      '#verify-email': 'register',
      '#forgot-password': 'reset',
      '#reset-password': 'reset',
    }[route] || (expired ? 'login' : null)
  return (
    <div className="public">
      <header className="mast">
        <a href="#home" className="brand">
          <span>
            <Layers />
          </span>
          <b>
            Retain<strong>AI</strong>
          </b>
        </a>
        {!mode && (
          <>
            <div className={'sectionNav ' + (open ? 'expanded' : '')}>
              {sections.map(([name, id]) => (
                <button
                  className="link"
                  key={id}
                  onClick={() => {
                    set(false)
                    document.getElementById(id).scrollIntoView()
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            <button
              className="mobile"
              aria-label="Toggle navigation"
              aria-expanded={open}
              onClick={() => set(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </>
        )}
        <div className="row">
          <button className="icon theme-button" onClick={toggle} aria-label="Switch theme">
            {dark ? <Sun /> : <Moon />}
          </button>
          {!mode && !expired && (
            <a href="#sign-in" className="alt">
              Sign In
            </a>
          )}
          {mode && !expired && (
            <a href="#home" className="alt">
              Home
            </a>
          )}
        </div>
      </header>
      {mode ? (
        <Auth
          mode={mode}
          key={route}
          expired={expired}
          guest={guest}
          withCode={route === '#verify-email' || route === '#reset-password'}
        />
      ) : (
        <Landing />
      )}
      <footer>
        <span>RetainAI · Academic decision support · Fictional data only</span>
        <a href={github} rel="noopener noreferrer" target="_blank">
          GitHub <ArrowUpRight />
        </a>
      </footer>
    </div>
  )
}
