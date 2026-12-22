import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, DollarSign, Info, Plus, ShieldAlert } from 'lucide-react'
import KpiCard from '../components/KpiCard'
import {
  createRetentionAction,
  extractApiError,
  fetchRetentionIntelligence,
  updateRetentionActionStatus,
} from '../services/api'

const currency = (v) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v || 0)

export default function RetentionIntelligencePage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [savingId, setSavingId] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchRetentionIntelligence()
      setData(res)
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleLogAction = async (customer) => {
    setSavingId(customer['Customer ID'])
    try {
      await createRetentionAction({
        customer_id: customer['Customer ID'],
        segment: `${customer.Contract} (${customer['Tenure in Months']}m)`,
        recommended_action:
          customer.Contract === 'Month-to-Month'
            ? 'Offer 1-Year/2-Year contract loyalty upgrade'
            : 'Proactive retention & billing review',
        owner: 'Retention Team',
        notes: `Logged from Retention Intelligence (${(customer.churn_probability * 100).toFixed(1)}% risk)`,
      })
      await loadData()
    } finally {
      setSavingId(null)
    }
  }

  const handleStatusChange = async (actionId, status) => {
    await updateRetentionActionStatus(actionId, status)
    await loadData()
  }

  if (loading && !data) {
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

  const summary = data?.risk_summary

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="High-Risk Active"
          value={(summary?.high_risk_count ?? 0).toLocaleString()}
          subtitle="Active accounts (prob >= 0.70)"
          icon={ShieldAlert}
          accent="red"
        />
        <KpiCard
          title="Medium-Risk Active"
          value={(summary?.medium_risk_count ?? 0).toLocaleString()}
          subtitle="Active accounts (0.30 to 0.70)"
          accent="amber"
        />
        <KpiCard
          title="Low-Risk Active"
          value={(summary?.low_risk_count ?? 0).toLocaleString()}
          subtitle="Active accounts (< 0.30)"
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          title="High-Risk Monthly Exposure"
          value={currency(summary?.high_risk_monthly_exposure)}
          subtitle="Monthly billing of High-Risk active accounts"
          icon={DollarSign}
          accent="navy"
        />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-slate-700">
        <Info className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
        <span>{data?.disclaimer}</span>
      </div>

      {/* Priority Segments */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
          Priority Retention Segments Requiring Investigation
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(data?.priority_segments || []).map((seg) => (
            <div key={seg.segment} className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
              <h3 className="text-sm font-bold text-slate-900">{seg.segment}</h3>
              <p className="mt-2 text-xs text-slate-600">
                Customers: <strong className="text-slate-900">{seg.customer_count.toLocaleString()}</strong> |
                Exposure: <strong className="text-slate-900">{currency(seg.monthly_exposure)}/mo</strong>
              </p>
              <p className="mt-2 text-xs text-blue-800 bg-blue-50 rounded-lg p-2.5">
                {seg.recommended_action}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Top High-Risk Customers & Action Tracker */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 mb-3">
            Top High-Risk Active Customers
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">Customer ID</th>
                  <th className="py-2 pr-3">Contract</th>
                  <th className="py-2 pr-3">Monthly</th>
                  <th className="py-2 pr-3">Risk</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.top_high_risk_customers || []).map((c) => (
                  <tr key={c['Customer ID']}>
                    <td className="py-2 pr-3 font-mono font-semibold">{c['Customer ID']}</td>
                    <td className="py-2 pr-3">{c.Contract}</td>
                    <td className="py-2 pr-3">${Number(c['Monthly Charge']).toFixed(2)}</td>
                    <td className="py-2 pr-3 font-bold text-rose-600">
                      {(c.churn_probability * 100).toFixed(1)}%
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        disabled={savingId === c['Customer ID']}
                        onClick={() => handleLogAction(c)}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                      >
                        <Plus className="h-3 w-3" /> Track
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 mb-3">
            Retention Action Tracker (SQLite Persisted)
          </h2>
          {(data?.tracked_actions || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No retention actions logged yet. Click &ldquo;Track&rdquo; on any high-risk customer to create a persistent action item.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {(data?.tracked_actions || []).map((act) => (
                <div key={act.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">{act.customer_id}</span>
                    <select
                      value={act.status}
                      onChange={(e) => handleStatusChange(act.id, e.target.value)}
                      className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold"
                    >
                      <option>Pending</option>
                      <option>In Progress</option>
                      <option>Completed</option>
                    </select>
                  </div>
                  <p className="mt-1 text-slate-700 font-medium">{act.recommended_action}</p>
                  <p className="mt-0.5 text-slate-500">{act.notes}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
