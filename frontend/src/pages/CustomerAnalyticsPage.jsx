import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, MapPin, RotateCcw, Users } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import KpiCard from '../components/KpiCard'
import { extractApiError, fetchCustomerAnalytics } from '../services/api'

const PIE_COLORS = ['#1d4ed8', '#0ea5e9', '#64748b', '#0f172a']

export default function CustomerAnalyticsPage({ filterOptions }) {
  const [filters, setFilters] = useState({
    customer_status: 'All',
    gender: 'All',
    age_group: 'All',
    contract: 'All',
    internet_service: 'All',
    tenure_group: 'All',
    payment_method: 'All',
    city: 'All',
  })
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchCustomerAnalytics(filters)
      setData(res)
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => {
    loadData()
  }, [loadData])

  const reset = () =>
    setFilters({
      customer_status: 'All',
      gender: 'All',
      age_group: 'All',
      contract: 'All',
      internet_service: 'All',
      tenure_group: 'All',
      payment_method: 'All',
      city: 'All',
    })

  const selectField = (key, label, items = []) => (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <select
        value={filters[key]}
        onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
      >
        <option value="All">All</option>
        {items.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Multi-Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-semibold text-slate-800">Customer Segment Filters</p>
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {selectField('customer_status', 'Customer Status', filterOptions?.customer_statuses)}
          {selectField('gender', 'Gender', filterOptions?.genders)}
          {selectField('age_group', 'Age Group', filterOptions?.age_groups)}
          {selectField('contract', 'Contract Type', filterOptions?.contracts)}
          {selectField('internet_service', 'Internet Service', filterOptions?.internet_services)}
          {selectField('tenure_group', 'Tenure Group', filterOptions?.tenure_groups)}
          {selectField('payment_method', 'Payment Method', filterOptions?.payment_methods)}
          {selectField('city', 'City (Top 25)', filterOptions?.cities)}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-5 w-5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          title="Filtered Customers"
          value={(data?.total_customers ?? 0).toLocaleString()}
          subtitle="Matching selected demographic & service filters"
          icon={Users}
          accent="navy"
        />
        <KpiCard
          title="Average Age"
          value={`${data?.avg_age ?? 0} yrs`}
          subtitle="Mean customer age in filtered view"
          accent="blue"
        />
        <KpiCard
          title="Average Tenure"
          value={`${data?.avg_tenure ?? 0} mo`}
          subtitle="Mean tenure in months"
          accent="emerald"
        />
      </div>

      {loading && !data ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Age Distribution */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Age Group Distribution</h2>
              <p className="text-xs text-slate-500 mb-4">Customer counts across age brackets</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.age_distribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="total_customers" name="Customers" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Gender Distribution */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Gender Distribution</h2>
              <p className="text-xs text-slate-500 mb-4">Customer split by gender</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data?.gender_distribution || []}
                      dataKey="total_customers"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={90}
                      label={({ label, total_customers }) => `${label}: ${total_customers.toLocaleString()}`}
                    >
                      {(data?.gender_distribution || []).map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Tenure Distribution */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Tenure Distribution</h2>
              <p className="text-xs text-slate-500 mb-4">Customer lifecycle volume by tenure cohort</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.tenure_distribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="total_customers" name="Customers" fill="#0284c7" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Contract & Internet Type */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Internet Service Breakdown</h2>
              <p className="text-xs text-slate-500 mb-4">Customer volume by internet connection type</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.internet_type_distribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="total_customers" name="Customers" fill="#0f172a" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Service Subscription Adoption */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">Service Subscription Adoption Rate (%)</h2>
            <p className="text-xs text-slate-500 mb-4">
              Percentage of filtered customers subscribed to each telecom add-on or billing feature
            </p>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.service_subscriptions || []} layout="vertical" margin={{ left: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" unit="%" domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="service" width={150} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => [`${val}%`, 'Adoption Rate']} />
                  <Bar dataKey="adoption_rate" name="Adoption (%)" fill="#2563eb" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top Geographic Cities */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Top 10 California Cities by Customer Volume</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-4">City</th>
                    <th className="py-2.5 pr-4">Customers</th>
                    <th className="py-2.5 pr-4">Churned</th>
                    <th className="py-2.5 pr-4">Churn Rate</th>
                    <th className="py-2.5">Avg Monthly Charge</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.top_cities || []).map((row) => (
                    <tr key={row.city} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{row.city}</td>
                      <td className="py-2.5 pr-4">{row.total_customers.toLocaleString()}</td>
                      <td className="py-2.5 pr-4">{row.churned_customers.toLocaleString()}</td>
                      <td className="py-2.5 pr-4">{row.churn_rate}%</td>
                      <td className="py-2.5">${row.avg_monthly_charge.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
