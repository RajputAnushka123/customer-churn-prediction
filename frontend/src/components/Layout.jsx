import { useState } from 'react'
import {
  Activity,
  BarChart3,
  BrainCircuit,
  Database,
  DollarSign,
  Layers,
  LayoutDashboard,
  Menu,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  Users,
  X,
} from 'lucide-react'

export const NAV_ITEMS = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Executive KPIs, churn trends, and business insights across the telecom portfolio.',
    icon: LayoutDashboard,
  },
  {
    id: 'customer-analytics',
    label: 'Customer Analytics',
    description: 'Demographics, tenure, contract, internet service, and payment method breakdowns.',
    icon: Users,
  },
  {
    id: 'churn-analysis',
    label: 'Churn Analysis',
    description: 'Historical churn rates and customer counts across key behavioral and billing segments.',
    icon: TrendingDown,
  },
  {
    id: 'segmentation',
    label: 'Customer Segmentation',
    description: 'Business-rule customer cohorts with tenure, spend, churn rate, and revenue contribution.',
    icon: Layers,
  },
  {
    id: 'predictions',
    label: 'Churn Predictions',
    description: 'Real-time individual scoring and bulk CSV churn prediction powered by the trained ML model.',
    icon: BrainCircuit,
  },
  {
    id: 'risk-explorer',
    label: 'Customer Risk Explorer',
    description: 'Searchable customer risk directory with probability scores and retention profiles.',
    icon: ShieldAlert,
  },
  {
    id: 'retention',
    label: 'Retention Intelligence',
    description: 'Risk-tier prioritization, recommended retention actions, and action tracking.',
    icon: Sparkles,
  },
  {
    id: 'revenue',
    label: 'Revenue Insights',
    description: 'Total revenue, contract & service revenue mix, and estimated billing exposure.',
    icon: DollarSign,
  },
  {
    id: 'model-performance',
    label: 'Model Performance',
    description: 'Evaluation metrics, confusion matrix, ROC/PR curves, and SHAP feature importance.',
    icon: Activity,
  },
  {
    id: 'data-explorer',
    label: 'Data Explorer',
    description: 'Dataset schema, missing-value audit, and interactive record preview.',
    icon: Database,
  },
]

export default function Layout({ activePage, onNavigate, health, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const currentNav = NAV_ITEMS.find((item) => item.id === activePage) || NAV_ITEMS[0]

  const isHealthy = health?.status === 'healthy'

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-68 shrink-0 bg-slate-900 text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-white">
                RetentionIQ
              </p>
              <p className="text-[11px] text-slate-400">
                Telco Churn Intelligence
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = item.id === activePage
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id)
                  setSidebarOpen(false)
                }}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="border-t border-slate-800 p-4 text-xs text-slate-400">
          <p className="font-medium text-slate-300">Data Source</p>
          <p className="mt-0.5">
            {health?.total_records
              ? `${health.total_records.toLocaleString()} customer records`
              : 'Connecting to backend...'}
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold text-slate-900 sm:text-xl">
                  {currentNav.label}
                </h1>
                <p className="truncate text-xs text-slate-500 sm:text-sm">
                  {currentNav.description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                  isHealthy
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isHealthy ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {isHealthy ? 'API Connected' : 'API Checking'}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
