import { useState } from 'react'
import { useApiRead } from './useApi'
import ReadError from './ReadError'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'

export default function EmployeeAnalyticsPage() {
  const [selectedDepartment, setSelectedDepartment] = useState('All')
  const { data: analytics, loading, error, retry } = useApiRead(
    `/api/analytics?department=${encodeURIComponent(selectedDepartment)}`
  )

  if (loading) {
    return <div className="panel" style={{ padding: 24 }}>Loading employee analytics...</div>
  }

  if (error) return <ReadError title="Unable to load analytics" error={error} retry={retry} />

  if (!analytics) return null

  return (
    <div className="employee-analytics">

      <div className="analytics-intro">
        <div>
          <p className="eyebrow">WORKFORCE DATA EXPLORATION</p>
          <h2>Employee Analytics</h2>
          <p>Explore real employee distribution and workforce patterns.</p>
        </div>

        <select
          value={selectedDepartment}
          onChange={(e) => setSelectedDepartment(e.target.value)}
          className="analytics-filter"
        >
          <option value="All">All Departments</option>
          <option value="Research & Development">Research & Development</option>
          <option value="Sales">Sales</option>
          <option value="Human Resources">Human Resources</option>
        </select>
      </div>

      <section className="analytics-summary">
        <div className="panel analytics-stat">
          <span>Total Employees</span>
          <h2>{analytics.total_employees.toLocaleString()}</h2>
        </div>

        <div className="panel analytics-stat">
          <span>Employees Stayed</span>
          <h2 className="green-text">{analytics.stayed.toLocaleString()}</h2>
        </div>

        <div className="panel analytics-stat">
          <span>Employees Left</span>
          <h2 className="red-text">{analytics.left.toLocaleString()}</h2>
        </div>
      </section>

      <section className="analytics-chart-grid">

        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Department Distribution</h3>
              <p>Employee count by department</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.department_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                <XAxis dataKey="name" stroke="currentColor" />
                <YAxis stroke="currentColor" />
                <Tooltip />
                <Bar
                  dataKey="employees"
                  fill="#8b7cff"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Attrition Distribution</h3>
              <p>Employees who stayed versus left</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.attrition_distribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={105}
                  innerRadius={65}
                  paddingAngle={4}
                >
                  <Cell fill="#24c99a" />
                  <Cell fill="#fa6685" />
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Job Satisfaction</h3>
              <p>Employee count by satisfaction rating</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.job_satisfaction}>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                <XAxis dataKey="rating" stroke="currentColor" />
                <YAxis stroke="currentColor" />
                <Tooltip />
                <Bar
                  dataKey="employees"
                  fill="#38bdf8"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Work-Life Balance</h3>
              <p>Employee count by work-life balance rating</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.work_life_balance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                <XAxis dataKey="rating" stroke="currentColor" />
                <YAxis stroke="currentColor" />
                <Tooltip />
                <Bar
                  dataKey="employees"
                  fill="#b18cff"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

        </div>

        {/* ATTRITION BY DEPARTMENT */}
        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Attrition by Department</h3>
              <p>Comparison of employees who stayed and left</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.attrition_by_department}>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                <XAxis dataKey="name" stroke="currentColor" />
                <YAxis stroke="currentColor" />
                <Tooltip />
                <Legend />
                <Bar dataKey="Stayed" fill="#24c99a" />
                <Bar dataKey="Left" fill="#fa6685" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ATTRITION BY JOB ROLE */}
        <div className="panel analytics-chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Attrition by Job Role</h3>
              <p>Retention comparison across job roles</p>
            </div>
          </div>

          <div className="rechart-area">
            <ResponsiveContainer width="100%" height="100%">

<BarChart
  data={analytics.attrition_by_job_role}
  layout="vertical"
  margin={{ top: 5, right: 25, left: 25, bottom: 5 }}
>
  <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
  <XAxis type="number" stroke="currentColor" />
  <YAxis
    type="category"
    dataKey="name"
    width={150}
    stroke="currentColor"
    fontSize={11}
  />
  <Tooltip />
  <Legend />
  <Bar dataKey="Stayed" fill="#24c99a" />
  <Bar dataKey="Left" fill="#fa6685" />
</BarChart>

            </ResponsiveContainer>
          </div>
        </div>

      </section>


      <p className="analytics-disclaimer">
        Source: IBM HR Analytics benchmark dataset.
        Attrition and satisfaction figures are descriptive statistics,
        not predictions.
      </p>

    </div>
  )
}
