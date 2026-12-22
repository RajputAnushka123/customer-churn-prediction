import { Filter, RotateCcw } from 'lucide-react'

export default function GlobalFilterBar({ options, filters, onChange, onReset }) {
  const handleSelect = (key, value) => {
    onChange({ ...filters, [key]: value })
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Filter className="h-4 w-4 text-blue-600" />
          <span>Global Filters</span>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Filters
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Customer Status
          </label>
          <select
            value={filters.customer_status || 'All'}
            onChange={(e) => handleSelect('customer_status', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            <option value="All">All Statuses</option>
            {(options?.customer_statuses || []).map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Contract Type
          </label>
          <select
            value={filters.contract || 'All'}
            onChange={(e) => handleSelect('contract', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            <option value="All">All Contracts</option>
            {(options?.contracts || []).map((contract) => (
              <option key={contract} value={contract}>
                {contract}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Internet Service
          </label>
          <select
            value={filters.internet_service || 'All'}
            onChange={(e) => handleSelect('internet_service', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            <option value="All">All</option>
            {(options?.internet_services || []).map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Payment Method
          </label>
          <select
            value={filters.payment_method || 'All'}
            onChange={(e) => handleSelect('payment_method', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            <option value="All">All Methods</option>
            {(options?.payment_methods || []).map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}
