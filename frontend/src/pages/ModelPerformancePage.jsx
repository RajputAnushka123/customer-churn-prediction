import { useEffect, useState } from 'react'
import { AlertCircle, Award } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { extractApiError, fetchModelPerformance } from '../services/api'

export default function ModelPerformancePage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchModelPerformance()
      .then(setData)
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        <AlertCircle className="h-5 w-5 text-rose-600" />
        <span>{error}</span>
      </div>
    )
  }

  const selected = (data?.models || []).find((m) => m.model_name === data?.selected_model) || data?.models?.[0]
  const cm = selected?.confusion_matrix

  return (
    <div className="space-y-6">
      {/* Production Model Banner */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-blue-600 p-2.5 text-white">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-blue-700">Selected Production Model</p>
            <h2 className="text-base font-bold text-slate-900">{data?.selected_model}</h2>
            <p className="text-xs text-slate-600">
              {data?.evaluation_dataset} (Train: {data?.train_size?.toLocaleString()} | Test:{' '}
              {data?.test_size?.toLocaleString()})
            </p>
          </div>
        </div>
      </div>

      {/* Model Comparison Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Model Evaluation Comparison</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2.5 pr-4">Model</th>
                <th className="py-2.5 pr-4">Accuracy</th>
                <th className="py-2.5 pr-4">Precision</th>
                <th className="py-2.5 pr-4">Recall</th>
                <th className="py-2.5 pr-4">F1-Score</th>
                <th className="py-2.5 pr-4">ROC-AUC</th>
                <th className="py-2.5">PR-AUC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.models || []).map((m) => (
                <tr
                  key={m.model_name}
                  className={m.model_name === data?.selected_model ? 'bg-blue-50/40 font-semibold' : ''}
                >
                  <td className="py-2.5 pr-4 text-slate-900">{m.model_name}</td>
                  <td className="py-2.5 pr-4">{(m.accuracy * 100).toFixed(2)}%</td>
                  <td className="py-2.5 pr-4">{(m.precision * 100).toFixed(2)}%</td>
                  <td className="py-2.5 pr-4">{(m.recall * 100).toFixed(2)}%</td>
                  <td className="py-2.5 pr-4">{(m.f1_score * 100).toFixed(2)}%</td>
                  <td className="py-2.5 pr-4 text-blue-700">{m.roc_auc.toFixed(4)}</td>
                  <td className="py-2.5">{m.pr_auc.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confusion Matrix + ROC + PR */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Confusion Matrix ({selected?.model_name})</h3>
          {cm && (
            <div className="grid grid-cols-2 gap-3 text-center text-xs">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4">
                <p className="text-slate-500">True Negative (Stayed)</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">{cm.tn}</p>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
                <p className="text-slate-500">False Positive</p>
                <p className="mt-1 text-2xl font-bold text-amber-700">{cm.fp}</p>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4">
                <p className="text-slate-500">False Negative</p>
                <p className="mt-1 text-2xl font-bold text-rose-700">{cm.fn}</p>
              </div>
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-4">
                <p className="text-slate-500">True Positive (Churned)</p>
                <p className="mt-1 text-2xl font-bold text-blue-700">{cm.tp}</p>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">ROC Curve (AUC = {selected?.roc_auc})</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={selected?.roc_curve || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="x" type="number" domain={[0, 1]} tick={{ fontSize: 11 }} />
                <YAxis type="number" domain={[0, 1]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="y" name="TPR" stroke="#1d4ed8" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Precision-Recall Curve (AUC = {selected?.pr_auc})</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={selected?.pr_curve || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="x" type="number" domain={[0, 1]} tick={{ fontSize: 11 }} />
                <YAxis type="number" domain={[0, 1]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="y" name="Precision" stroke="#059669" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* SHAP Feature Importance */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900">Global TreeSHAP Feature Importance (Top 15)</h3>
        <p className="text-xs text-slate-500 mb-4">Mean absolute Shapley contribution across test predictions</p>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.feature_importance || []} layout="vertical" margin={{ left: 60 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="feature" width={180} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="mean_abs_shap" name="Mean |SHAP|" fill="#0f172a" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Plain-English Metric Guide */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Plain-English Metric Guide</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          {Object.entries(data?.metric_explanations || {}).map(([metric, desc]) => (
            <div key={metric} className="rounded-lg bg-slate-50 p-3 border border-slate-100">
              <p className="font-bold text-slate-900">{metric}</p>
              <p className="mt-1 text-slate-600">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
