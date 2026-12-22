import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Cpu, Layers } from 'lucide-react'
import { extractApiError, fetchSegmentation } from '../services/api'

const currency = (v) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v || 0)

export default function SegmentationPage() {
  const [selectedId, setSelectedId] = useState('high_value')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchSegmentation(selectedId, 25)
      setData(res)
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setLoading(false)
    }
  }, [selectedId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const segments = data?.segments || []
  const selectedSeg = segments.find((s) => s.id === selectedId)

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-5 w-5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Segment Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {segments.map((seg) => {
          const active = seg.id === selectedId
          return (
            <button
              key={seg.id}
              type="button"
              onClick={() => setSelectedId(seg.id)}
              className={`text-left rounded-xl border p-4 transition ${
                active
                  ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">{seg.name}</h3>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    seg.is_ml_segment
                      ? 'bg-purple-100 text-purple-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {seg.is_ml_segment ? <Cpu className="h-3 w-3" /> : <Layers className="h-3 w-3" />}
                  {seg.is_ml_segment ? 'ML Risk' : 'Business Rule'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{seg.rule}</p>

              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">Customers</span>
                  <p className="font-bold text-slate-900">{seg.customer_count.toLocaleString()}</p>
                </div>
                <div>
                  <span className="text-slate-500">Churn Rate</span>
                  <p className="font-bold text-rose-600">{seg.churn_rate}%</p>
                </div>
                <div>
                  <span className="text-slate-500">Avg Tenure</span>
                  <p className="font-semibold text-slate-800">{seg.avg_tenure} mo</p>
                </div>
                <div>
                  <span className="text-slate-500">Avg Monthly</span>
                  <p className="font-semibold text-slate-800">${seg.avg_monthly_charge.toFixed(2)}</p>
                </div>
              </div>
              <div className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-600">
                Revenue Contribution: <span className="font-bold text-slate-900">{currency(seg.total_revenue)}</span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Selected Segment Sample Records */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Segment Records: {selectedSeg?.name || selectedId}
            </h2>
            <p className="text-xs text-slate-500">
              Showing up to 25 customers matching rule: {selectedSeg?.rule}
            </p>
          </div>
        </div>

        {loading && !data ? (
          <div className="h-48 animate-pulse rounded-lg bg-slate-100" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4">Customer ID</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Contract</th>
                  <th className="py-2.5 pr-4">Tenure</th>
                  <th className="py-2.5 pr-4">Monthly Charge</th>
                  <th className="py-2.5 pr-4">Total Revenue</th>
                  <th className="py-2.5 pr-4">ML Churn Prob</th>
                  <th className="py-2.5">Risk Tier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.sample_customers || []).map((c) => (
                  <tr key={c['Customer ID']} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-slate-900">
                      {c['Customer ID']}
                    </td>
                    <td className="py-2.5 pr-4">{c['Customer Status']}</td>
                    <td className="py-2.5 pr-4">{c.Contract}</td>
                    <td className="py-2.5 pr-4">{c['Tenure in Months']} mo</td>
                    <td className="py-2.5 pr-4">${Number(c['Monthly Charge']).toFixed(2)}</td>
                    <td className="py-2.5 pr-4">{currency(c['Total Revenue'])}</td>
                    <td className="py-2.5 pr-4">
                      {c.churn_probability != null ? `${(c.churn_probability * 100).toFixed(1)}%` : 'N/A'}
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          c.risk_category === 'High'
                            ? 'bg-rose-100 text-rose-700'
                            : c.risk_category === 'Medium'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {c.risk_category}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
