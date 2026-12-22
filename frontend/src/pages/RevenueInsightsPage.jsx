import { useEffect, useState } from 'react'
import { AlertCircle, DollarSign, Info, ShieldAlert, TrendingUp } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import KpiCard from '../components/KpiCard'
import { extractApiError, fetchRevenueInsights } from '../services/api'

const currency = (v) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v || 0)

export default function RevenueInsightsPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchRevenueInsights()
      .then(setData)
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        <AlertCircle className="h-5 w-5 text-rose-600" />
        <span>{error}</span>
      </div>
    )
  }

  const kpis = data?.kpis

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Cumulative Revenue"
          value={currency(kpis?.total_revenue)}
          subtitle="All historical revenue across portfolio"
          icon={DollarSign}
          accent="navy"
        />
        <KpiCard
          title="Active Monthly Recurring"
          value={currency(kpis?.active_monthly_recurring)}
          subtitle="Monthly Charge sum (Stayed + Joined)"
          icon={TrendingUp}
          accent="emerald"
        />
        <KpiCard
          title="High-Risk Monthly Exposure"
          value={currency(kpis?.predicted_high_risk_monthly_exposure)}
          subtitle="Active accounts with ML risk >= 0.70"
          icon={ShieldAlert}
          accent="amber"
        />
        <KpiCard
          title="Historical Churned Monthly"
          value={currency(kpis?.historical_churned_monthly_billing)}
          subtitle="Monthly billing of past churned accounts"
          icon={AlertCircle}
          accent="red"
        />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-slate-700">
        <Info className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
        <p>
          <span className="font-semibold text-slate-900">Estimation & Non-Double-Counting Note: </span>
          {data?.methodology_note}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Total Revenue by Contract Type</h2>
          <p className="text-xs text-slate-500 mb-4">Cumulative revenue contribution ($)</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.revenue_by_contract || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [currency(val), 'Total Revenue']} />
                <Bar dataKey="total_revenue" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Total Revenue by Internet Type</h2>
          <p className="text-xs text-slate-500 mb-4">Cumulative revenue across connection tiers</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.revenue_by_internet_type || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [currency(val), 'Total Revenue']} />
                <Bar dataKey="total_revenue" fill="#0f172a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Revenue by Customer Status</h2>
          <p className="text-xs text-slate-500 mb-4">Stayed vs Churned vs Joined historical revenue</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.revenue_by_status || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [currency(val), 'Total Revenue']} />
                <Bar dataKey="total_revenue" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Revenue Distribution by Tenure Cohort</h2>
          <p className="text-xs text-slate-500 mb-4">Mutually exclusive tenure buckets (no double-counting)</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.revenue_by_tenure_group || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [currency(val), 'Total Revenue']} />
                <Bar dataKey="total_revenue" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
