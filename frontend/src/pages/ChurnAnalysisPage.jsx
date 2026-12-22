import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Lightbulb, RotateCcw } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { extractApiError, fetchChurnAnalysis } from '../services/api'

export default function ChurnAnalysisPage({ filterOptions }) {
  const [filters, setFilters] = useState({
    contract: 'All',
    internet_service: 'All',
    payment_method: 'All',
    age_group: 'All',
  })
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchChurnAnalysis(filters)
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
      contract: 'All',
      internet_service: 'All',
      payment_method: 'All',
      age_group: 'All',
    })

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-semibold text-slate-800">Churn Analysis Filters</p>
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
          {[
            ['contract', 'Contract Type', filterOptions?.contracts],
            ['internet_service', 'Internet Service', filterOptions?.internet_services],
            ['payment_method', 'Payment Method', filterOptions?.payment_methods],
            ['age_group', 'Age Group', filterOptions?.age_groups],
          ].map(([key, label, opts]) => (
            <div key={key}>
              <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
              <select
                value={filters[key]}
                onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800"
              >
                <option value="All">All</option>
                {(opts || []).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-5 w-5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Churn by Contract */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Churn Rate & Count by Contract</h2>
              <p className="text-xs text-slate-500 mb-4">Historical churn percentage across contract types</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.by_contract || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip
                      formatter={(val, name, props) => [
                        `${val}% (${props.payload.churned_customers.toLocaleString()} / ${props.payload.total_customers.toLocaleString()})`,
                        'Churn Rate',
                      ]}
                    />
                    <Bar dataKey="churn_rate" name="Churn Rate (%)" fill="#e11d48" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Churn by Monthly Charge Range */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Churn Rate by Monthly Charges Range</h2>
              <p className="text-xs text-slate-500 mb-4">Observed churn across monthly billing brackets</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.by_monthly_charge_range || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Churn Rate']} />
                    <Bar dataKey="churn_rate" name="Churn Rate (%)" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Churn by Payment Method */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Churn Rate by Payment Method</h2>
              <p className="text-xs text-slate-500 mb-4">Bank Withdrawal vs Credit Card vs Mailed Check</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.by_payment_method || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Churn Rate']} />
                    <Bar dataKey="churn_rate" name="Churn Rate (%)" fill="#0f172a" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Churn by Additional Services */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Churn by Additional Support & Security Services</h2>
              <p className="text-xs text-slate-500 mb-4">With vs without add-on service (correlation, not causation)</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.by_additional_services || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="service" tick={{ fontSize: 10 }} />
                    <YAxis unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => [`${val}%`, '']} />
                    <Legend />
                    <Bar dataKey="without_service_churn_rate" name="Without Service (%)" fill="#e11d48" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="with_service_churn_rate" name="With Service (%)" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Key Findings */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Lightbulb className="h-5 w-5 text-amber-500" />
              <h2 className="text-sm font-bold text-slate-900">Key Churn Pattern Findings</h2>
            </div>
            <ul className="space-y-2 text-sm text-slate-700">
              {(data?.key_findings || []).map((f, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-600" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  )
}
