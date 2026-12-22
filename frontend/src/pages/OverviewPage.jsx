import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  Clock,
  DollarSign,
  Info,
  Lightbulb,
  Percent,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import GlobalFilterBar from '../components/GlobalFilterBar'
import KpiCard from '../components/KpiCard'
import { extractApiError, fetchOverview } from '../services/api'

const STATUS_COLORS = {
  Stayed: '#1d4ed8',
  Churned: '#e11d48',
  Joined: '#059669',
}

const currency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(val || 0)

const currencyExact = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val || 0)

export default function OverviewPage({ filterOptions }) {
  const [filters, setFilters] = useState({
    customer_status: 'All',
    contract: 'All',
    internet_service: 'All',
    payment_method: 'All',
  })
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadOverview = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchOverview(filters)
      setData(result)
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => {
    loadOverview()
  }, [loadOverview])

  const handleReset = () => {
    setFilters({
      customer_status: 'All',
      contract: 'All',
      internet_service: 'All',
      payment_method: 'All',
    })
  }

  const kpis = data?.kpis
  const charts = data?.charts

  return (
    <div className="space-y-6">
      <GlobalFilterBar
        options={filterOptions}
        filters={filters}
        onChange={setFilters}
        onReset={handleReset}
      />

      {error && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>Failed to load overview metrics: {error}</span>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
            />
          ))}
        </div>
      ) : (
        <>
          {/* KPI Grid */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <KpiCard
              title="Total Customers"
              value={(kpis?.total_customers ?? 0).toLocaleString()}
              subtitle="Filtered portfolio count"
              icon={Users}
              accent="navy"
            />
            <KpiCard
              title="Active Customers"
              value={(kpis?.active_customers ?? 0).toLocaleString()}
              subtitle="Stayed + Joined customers"
              icon={UserCheck}
              accent="emerald"
            />
            <KpiCard
              title="Churned Customers"
              value={(kpis?.churned_customers ?? 0).toLocaleString()}
              subtitle="Customers with status = Churned"
              icon={UserMinus}
              accent="red"
            />
            <KpiCard
              title="Overall Churn Rate"
              value={`${kpis?.overall_churn_rate ?? 0}%`}
              subtitle="Churned / Total filtered customers"
              icon={TrendingDown}
              accent="red"
            />
            <KpiCard
              title="Customer Retention Rate"
              value={`${kpis?.retention_rate ?? 0}%`}
              subtitle="100% - Overall Churn Rate"
              icon={ShieldCheck}
              accent="emerald"
            />
            <KpiCard
              title="Avg Customer Tenure"
              value={`${kpis?.avg_tenure ?? 0} mo`}
              subtitle="Mean tenure in months"
              icon={Clock}
              accent="blue"
            />
            <KpiCard
              title="Avg Monthly Charges"
              value={currencyExact(kpis?.avg_monthly_charges)}
              subtitle="Mean monthly recurring charge"
              icon={Percent}
              accent="blue"
            />
            <KpiCard
              title="Total Revenue"
              value={currency(kpis?.total_revenue)}
              subtitle="Cumulative historical revenue"
              icon={DollarSign}
              accent="navy"
            />
            <KpiCard
              title="Estimated Revenue at Risk"
              value={currency(kpis?.estimated_revenue_at_risk)}
              subtitle="Monthly billing of churned accounts (exposure estimate)"
              icon={AlertCircle}
              accent="amber"
            />
          </section>

          {/* Estimation Note */}
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-slate-700">
            <Info className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
            <p>
              <span className="font-semibold text-slate-900">Revenue at Risk Methodology: </span>
              {kpis?.revenue_at_risk_method}
            </p>
          </div>

          {/* Charts Row 1 */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Customer Status Distribution */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Customer Status Distribution
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Breakdown of Stayed, Churned, and Joined customers
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts?.status_distribution || []}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={95}
                      paddingAngle={3}
                      label={({ status, percentage }) => `${status} (${percentage}%)`}
                    >
                      {(charts?.status_distribution || []).map((entry) => (
                        <Cell
                          key={entry.status}
                          fill={STATUS_COLORS[entry.status] || '#64748b'}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val, name, props) => [
                        `${Number(val).toLocaleString()} (${props.payload.percentage}%)`,
                        name,
                      ]}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Churn Rate by Contract Type */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Churn Rate by Contract Type
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Observed churn percentage across contract commitments
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts?.churn_by_contract || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip
                      formatter={(value, name) =>
                        name === 'churn_rate' ? [`${value}%`, 'Churn Rate'] : [value, name]
                      }
                    />
                    <Bar
                      dataKey="churn_rate"
                      name="Churn Rate (%)"
                      fill="#1d4ed8"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Charts Row 2 */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Churn Rate by Tenure Group */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Churn Rate by Tenure Group
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Lifecycle churn trend from 0–6 months through 49+ months
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={charts?.churn_by_tenure_group || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Churn Rate']} />
                    <Line
                      type="monotone"
                      dataKey="churn_rate"
                      name="Churn Rate (%)"
                      stroke="#e11d48"
                      strokeWidth={3}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Churn Rate by Internet Type */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Churn Rate by Internet Service Type
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Churn comparison across Fiber Optic, DSL, Cable, and No Internet
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts?.churn_by_internet_type || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Churn Rate']} />
                    <Bar
                      dataKey="churn_rate"
                      name="Churn Rate (%)"
                      fill="#0f172a"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Charts Row 3 */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Monthly Charges Comparison */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Monthly Charges: Churned vs Retained
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Mean and median monthly billing comparison ($)
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts?.monthly_charges_comparison || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="group" tick={{ fontSize: 11 }} />
                    <YAxis unit="$" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => [currencyExact(val), '']} />
                    <Legend />
                    <Bar dataKey="avg_monthly_charge" name="Average ($)" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="median_monthly_charge" name="Median ($)" fill="#64748b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Payment Method Distribution */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Customers by Payment Method
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Total customer volume and churned count per method
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts?.payment_method_distribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="retained_customers" name="Retained" stackId="a" fill="#1d4ed8" />
                    <Bar dataKey="churned_customers" name="Churned" stackId="a" fill="#e11d48" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Churn by Age Group */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Churn Rate by Age Group
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Demographic churn distribution across age brackets
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts?.churn_by_age_group || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Churn Rate']} />
                    <Bar
                      dataKey="churn_rate"
                      name="Churn Rate (%)"
                      fill="#0284c7"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Plain-English Business Insights */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Lightbulb className="h-5 w-5 text-amber-500" />
              <h2 className="text-sm font-bold text-slate-900">
                Key Business Insights (Calculated Dynamically)
              </h2>
            </div>
            <ul className="space-y-2 text-sm text-slate-700">
              {(data?.business_insights || []).map((insight, index) => (
                <li key={index} className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                  <span>{insight}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}
