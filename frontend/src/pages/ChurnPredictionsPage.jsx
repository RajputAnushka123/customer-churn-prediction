import { useState } from 'react'
import { AlertCircle, BrainCircuit, Download, FileSpreadsheet, Upload } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { extractApiError, predictBatchCsv, predictSingleCustomer } from '../services/api'

const INITIAL_FORM = {
  Gender: 'Female',
  Age: 42,
  Married: 'No',
  'Number of Dependents': 0,
  'Number of Referrals': 0,
  'Tenure in Months': 4,
  Offer: 'None',
  'Phone Service': 'Yes',
  'Multiple Lines': 'No',
  'Internet Service': 'Yes',
  'Internet Type': 'Fiber Optic',
  'Avg Monthly GB Download': 25,
  'Online Security': 'No',
  'Online Backup': 'No',
  'Device Protection Plan': 'No',
  'Premium Tech Support': 'No',
  'Streaming TV': 'Yes',
  'Streaming Movies': 'No',
  'Streaming Music': 'No',
  'Unlimited Data': 'Yes',
  Contract: 'Month-to-Month',
  'Paperless Billing': 'Yes',
  'Payment Method': 'Bank Withdrawal',
  'Monthly Charge': 85.0,
  'Total Charges': 340.0,
}

export default function ChurnPredictionsPage() {
  const [tab, setTab] = useState('individual')
  const [form, setForm] = useState(INITIAL_FORM)
  const [prediction, setPrediction] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const [csvFile, setCsvFile] = useState(null)
  const [csvPreview, setCsvPreview] = useState([])
  const [batchResult, setBatchResult] = useState(null)
  const [batchLoading, setBatchLoading] = useState(false)
  const [batchError, setBatchError] = useState(null)

  const handlePredict = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await predictSingleCustomer(form)
      setPrediction(res)
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setLoading(false)
    }
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    setBatchError(null)
    setBatchResult(null)
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setBatchError('Please select a valid .csv file.')
      return
    }
    setCsvFile(file)
    const reader = new FileReader()
    reader.onload = (evt) => {
      const text = String(evt.target?.result || '')
      const lines = text.split(/\r?\n/).filter(Boolean).slice(0, 6)
      setCsvPreview(lines.map((line) => line.split(',')))
    }
    reader.readAsText(file)
  }

  const handleBatchSubmit = async () => {
    if (!csvFile) return
    setBatchLoading(true)
    setBatchError(null)
    try {
      const res = await predictBatchCsv(csvFile)
      setBatchResult(res)
    } catch (err) {
      setBatchError(extractApiError(err))
    } finally {
      setBatchLoading(false)
    }
  }

  const downloadBatchCsv = () => {
    if (!batchResult?.csv_content) return
    const blob = new Blob([batchResult.csv_content], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'churn_batch_predictions.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const riskBadge = (risk) => {
    if (risk === 'High') return 'bg-rose-100 text-rose-800 border-rose-200'
    if (risk === 'Medium') return 'bg-amber-100 text-amber-800 border-amber-200'
    return 'bg-emerald-100 text-emerald-800 border-emerald-200'
  }

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setTab('individual')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'individual' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Individual Customer Prediction
        </button>
        <button
          type="button"
          onClick={() => setTab('batch')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'batch' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Bulk CSV Prediction
        </button>
      </div>

      {tab === 'individual' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handlePredict}
            className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900">Customer Attributes</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Contract</label>
                <select
                  value={form.Contract}
                  onChange={(e) => setForm({ ...form, Contract: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                >
                  <option>Month-to-Month</option>
                  <option>One Year</option>
                  <option>Two Year</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tenure (Months)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={form['Tenure in Months']}
                  onChange={(e) => setForm({ ...form, 'Tenure in Months': Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Monthly Charge ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form['Monthly Charge']}
                  onChange={(e) => setForm({ ...form, 'Monthly Charge': Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Total Charges ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form['Total Charges']}
                  onChange={(e) => setForm({ ...form, 'Total Charges': Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Internet Type</label>
                <select
                  value={form['Internet Type']}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      'Internet Type': e.target.value,
                      'Internet Service': e.target.value === 'None' ? 'No' : 'Yes',
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                >
                  <option>Fiber Optic</option>
                  <option>DSL</option>
                  <option>Cable</option>
                  <option>None</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Payment Method</label>
                <select
                  value={form['Payment Method']}
                  onChange={(e) => setForm({ ...form, 'Payment Method': e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                >
                  <option>Bank Withdrawal</option>
                  <option>Credit Card</option>
                  <option>Mailed Check</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Age</label>
                <input
                  type="number"
                  min={18}
                  max={120}
                  value={form.Age}
                  onChange={(e) => setForm({ ...form, Age: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Online Security</label>
                <select
                  value={form['Online Security']}
                  onChange={(e) => setForm({ ...form, 'Online Security': e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                >
                  <option>No</option>
                  <option>Yes</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Premium Tech Support</label>
                <select
                  value={form['Premium Tech Support']}
                  onChange={(e) => setForm({ ...form, 'Premium Tech Support': e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                >
                  <option>No</option>
                  <option>Yes</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Offer</label>
                <select
                  value={form.Offer}
                  onChange={(e) => setForm({ ...form, Offer: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                >
                  <option>None</option>
                  <option>Offer A</option>
                  <option>Offer B</option>
                  <option>Offer C</option>
                  <option>Offer D</option>
                  <option>Offer E</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Number of Referrals</label>
                <input
                  type="number"
                  min={0}
                  value={form['Number of Referrals']}
                  onChange={(e) => setForm({ ...form, 'Number of Referrals': Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Paperless Billing</label>
                <select
                  value={form['Paperless Billing']}
                  onChange={(e) => setForm({ ...form, 'Paperless Billing': e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                >
                  <option>Yes</option>
                  <option>No</option>
                </select>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <BrainCircuit className="h-4 w-4" />
              {loading ? 'Scoring Customer...' : 'Predict Churn Risk'}
            </button>
          </form>

          {/* Prediction Result Panel */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-4">Prediction & SHAP Explanation</h2>
            {!prediction ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                Submit customer attributes on the left to compute real-time churn probability and TreeSHAP drivers.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4 border border-slate-200">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Churn Probability</p>
                    <p className="text-3xl font-bold text-slate-900">
                      {(prediction.churn_probability * 100).toFixed(1)}%
                    </p>
                    <p className="text-xs font-medium text-slate-600 mt-0.5">
                      {prediction.predicted_label} ({prediction.model_name})
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${riskBadge(
                      prediction.risk_category
                    )}`}
                  >
                    {prediction.risk_category} Risk
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-slate-700 bg-blue-50/70 border border-blue-100 rounded-lg p-3">
                  {prediction.explanation}
                </p>

                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Top Contributing Factors (TreeSHAP Impact)
                  </p>
                  <div className="space-y-2">
                    {(prediction.top_factors || []).map((f) => (
                      <div
                        key={f.feature}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{f.feature}</span>
                          <span className="ml-2 text-slate-500">= {f.value}</span>
                        </div>
                        <span
                          className={`font-mono font-semibold ${
                            f.shap_impact > 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {f.shap_impact > 0 ? `+${f.shap_impact}` : f.shap_impact}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Bulk CSV Prediction */
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Bulk CSV Customer Scoring</h2>
                <p className="text-xs text-slate-500">
                  Upload a CSV with customer attributes (missing optional columns default to dataset medians/modes).
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                <Upload className="h-4 w-4" />
                <span>{csvFile ? csvFile.name : 'Choose CSV File'}</span>
                <input type="file" accept=".csv" onChange={handleFileSelect} className="hidden" />
              </label>
            </div>

            {csvPreview.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      {csvPreview[0].slice(0, 8).map((h, i) => (
                        <th key={i} className="px-3 py-2 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {csvPreview.slice(1).map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.slice(0, 8).map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-1.5 text-slate-700">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {batchError && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{batchError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!csvFile || batchLoading}
              onClick={handleBatchSubmit}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {batchLoading ? 'Scoring CSV...' : 'Run Bulk Prediction'}
            </button>
          </div>

          {batchResult && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Scored {batchResult.total_scored.toLocaleString()} Customers
                  </h3>
                  <p className="text-xs text-slate-500">
                    Predicted Churn: {batchResult.predicted_churn_count.toLocaleString()} accounts
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadBatchCsv}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Download className="h-4 w-4" />
                  Download Results CSV
                </button>
              </div>

              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { tier: 'High', count: batchResult.risk_distribution.High },
                      { tier: 'Medium', count: batchResult.risk_distribution.Medium },
                      { tier: 'Low', count: batchResult.risk_distribution.Low },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="tier" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="count" name="Customers" radius={[6, 6, 0, 0]}>
                      <Cell fill="#e11d48" />
                      <Cell fill="#f59e0b" />
                      <Cell fill="#059669" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
