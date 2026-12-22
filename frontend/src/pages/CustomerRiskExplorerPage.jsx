import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { extractApiError, fetchCustomerDetail, fetchCustomerRiskList } from '../services/api'

export default function CustomerRiskExplorerPage({ filterOptions }) {
  const [search, setSearch] = useState('')
  const [riskCategory, setRiskCategory] = useState('All')
  const [contract, setContract] = useState('All')
  const [sortBy, setSortBy] = useState('churn_probability')
  const [sortOrder, setSortOrder] = useState('desc')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const loadList = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchCustomerRiskList({
        search,
        risk_category: riskCategory,
        contract,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 15,
      })
      setData(res)
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setLoading(false)
    }
  }, [search, riskCategory, contract, sortBy, sortOrder, page])

  useEffect(() => {
    loadList()
  }, [loadList])

  const openDetail = async (customerId) => {
    setDetailLoading(true)
    try {
      const res = await fetchCustomerDetail(customerId)
      setSelectedCustomer(res)
    } catch {
      setSelectedCustomer(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')
    } else {
      setSortBy(col)
      setSortOrder('desc')
    }
    setPage(1)
  }

  return (
    <div className="space-y-5">
      {/* Search & Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2 relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by Customer ID (e.g. 0004-TLHLJ)..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <select
          value={riskCategory}
          onChange={(e) => {
            setRiskCategory(e.target.value)
            setPage(1)
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="All">All Risk Tiers</option>
          <option value="High">High Risk</option>
          <option value="Medium">Medium Risk</option>
          <option value="Low">Low Risk</option>
        </select>
        <select
          value={contract}
          onChange={(e) => {
            setContract(e.target.value)
            setPage(1)
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="All">All Contracts</option>
          {(filterOptions?.contracts || []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('customer_id')}>
                  Customer ID
                </th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('tenure')}>
                  Tenure
                </th>
                <th className="px-4 py-3">Contract</th>
                <th className="px-4 py-3">Internet</th>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('monthly_charges')}>
                  Monthly
                </th>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('total_revenue')}>
                  Total Revenue
                </th>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('churn_probability')}>
                  Churn Prob
                </th>
                <th className="px-4 py-3">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    Loading customer risk records...
                  </td>
                </tr>
              ) : (data?.items || []).length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    No customers match your search/filters.
                  </td>
                </tr>
              ) : (
                (data?.items || []).map((row) => (
                  <tr
                    key={row.customer_id}
                    onClick={() => openDetail(row.customer_id)}
                    className="cursor-pointer hover:bg-blue-50/40 transition"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                      {row.customer_id}
                    </td>
                    <td className="px-4 py-3">{row.customer_status}</td>
                    <td className="px-4 py-3">{row.tenure} mo</td>
                    <td className="px-4 py-3">{row.contract}</td>
                    <td className="px-4 py-3">{row.internet_service}</td>
                    <td className="px-4 py-3">${row.monthly_charges.toFixed(2)}</td>
                    <td className="px-4 py-3">${row.total_revenue.toLocaleString()}</td>
                    <td className="px-4 py-3 font-semibold">
                      {row.churn_probability != null
                        ? `${(row.churn_probability * 100).toFixed(1)}%`
                        : 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.risk_category === 'High'
                            ? 'bg-rose-100 text-rose-700'
                            : row.risk_category === 'Medium'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {row.risk_category}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Showing page {data?.page || 1} of {data?.total_pages || 1} (
            {(data?.total || 0).toLocaleString()} customers)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <button
              type="button"
              disabled={page >= (data?.total_pages || 1)}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Customer Detail Modal */}
      {(selectedCustomer || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Customer Detail: {selectedCustomer?.profile?.customer_id || 'Loading...'}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailLoading ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading profile & SHAP drivers...</p>
            ) : (
              <div className="mt-4 space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 rounded-xl bg-slate-50 p-4">
                  <div>
                    <span className="text-xs text-slate-500">Status</span>
                    <p className="font-semibold">{selectedCustomer.profile.customer_status}</p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Contract</span>
                    <p className="font-semibold">{selectedCustomer.profile.contract}</p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Tenure</span>
                    <p className="font-semibold">{selectedCustomer.profile.tenure_months} months</p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Monthly Charge</span>
                    <p className="font-semibold">${selectedCustomer.billing.monthly_charge.toFixed(2)}</p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Total Revenue</span>
                    <p className="font-semibold">${selectedCustomer.billing.total_revenue.toLocaleString()}</p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Churn Probability</span>
                    <p className="font-bold text-rose-600">
                      {(selectedCustomer.prediction.churn_probability * 100).toFixed(1)}% (
                      {selectedCustomer.prediction.risk_category})
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">
                    Top Model Risk Drivers (TreeSHAP)
                  </h4>
                  <div className="space-y-1.5">
                    {(selectedCustomer.prediction.main_risk_factors || []).map((f) => (
                      <div
                        key={f.feature}
                        className="flex justify-between rounded-lg border border-slate-100 px-3 py-1.5 text-xs"
                      >
                        <span>
                          <strong>{f.feature}</strong> ({f.value})
                        </span>
                        <span className={f.shap_impact > 0 ? 'text-rose-600 font-mono' : 'text-emerald-600 font-mono'}>
                          {f.shap_impact > 0 ? `+${f.shap_impact}` : f.shap_impact}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">
                    Recommended Retention Actions
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {(selectedCustomer.recommended_actions || []).map((rec, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1 h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
