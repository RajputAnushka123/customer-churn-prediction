import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import KpiCard from '../components/KpiCard'
import {
  extractApiError,
  fetchDatasetOverview,
  fetchDatasetPreview,
  getExportCsvUrl,
} from '../services/api'

export default function DataExplorerPage({ filterOptions }) {
  const [overview, setOverview] = useState(null)
  const [preview, setPreview] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('All')
  const [contract, setContract] = useState('All')
  const [page, setPage] = useState(1)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchDatasetOverview()
      .then(setOverview)
      .catch((err) => setError(extractApiError(err)))
  }, [])

  const loadPreview = useCallback(async () => {
    try {
      const res = await fetchDatasetPreview({
        search,
        customer_status: status,
        contract,
        page,
        page_size: 15,
      })
      setPreview(res)
    } catch (err) {
      setError(extractApiError(err))
    }
  }, [search, status, contract, page])

  useEffect(() => {
    loadPreview()
  }, [loadPreview])

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          title="Total Records"
          value={(overview?.total_records ?? 0).toLocaleString()}
          subtitle="Cleaned telecom customer rows"
          accent="navy"
        />
        <KpiCard
          title="Raw / Cleaned Columns"
          value={`${overview?.raw_columns_count ?? 0} / ${overview?.cleaned_columns_count ?? 0}`}
          subtitle="Added derived binary Churn target"
          accent="blue"
        />
        <KpiCard
          title="Duplicate Rows"
          value={overview?.duplicate_rows ?? 0}
          subtitle="Verified zero duplicate records"
          accent="emerald"
        />
      </div>

      {/* Preview Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-60 flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search Customer ID or City..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="All">All Statuses</option>
            {(filterOptions?.customer_statuses || []).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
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
        <a
          href={getExportCsvUrl({ customer_status: status, contract })}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Download className="h-4 w-4" />
          Download Filtered CSV
        </a>
      </div>

      {/* Preview Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
              <tr>
                {(preview?.columns || []).map((col) => (
                  <th key={col} className="px-3 py-2.5 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(preview?.rows || []).map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  {(preview?.columns || []).map((col) => (
                    <td key={col} className="px-3 py-2 whitespace-nowrap text-slate-700">
                      {row[col] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Page {preview?.page || 1} of {preview?.total_pages || 1} ({(preview?.total || 0).toLocaleString()} rows)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <button
              type="button"
              disabled={page >= (preview?.total_pages || 1)}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Schema & Missing Value Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
          Raw Dataset Schema & Missing-Value Audit
        </h2>
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase sticky top-0 bg-white">
              <tr>
                <th className="py-2 pr-4">Column</th>
                <th className="py-2 pr-4">Data Type</th>
                <th className="py-2 pr-4">Raw Missing</th>
                <th className="py-2 pr-4">Missing %</th>
                <th className="py-2">Unique Values</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(overview?.columns || []).map((c) => (
                <tr key={c.column}>
                  <td className="py-2 pr-4 font-medium text-slate-900">{c.column}</td>
                  <td className="py-2 pr-4 font-mono text-slate-600">{c.dtype}</td>
                  <td className="py-2 pr-4">{c.missing_count}</td>
                  <td className="py-2 pr-4">{c.missing_pct}%</td>
                  <td className="py-2">{c.unique_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
