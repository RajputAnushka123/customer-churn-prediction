import { useEffect, useState } from 'react'
import Layout from './components/Layout'
import ChurnAnalysisPage from './pages/ChurnAnalysisPage'
import ChurnPredictionsPage from './pages/ChurnPredictionsPage'
import CustomerAnalyticsPage from './pages/CustomerAnalyticsPage'
import CustomerRiskExplorerPage from './pages/CustomerRiskExplorerPage'
import DataExplorerPage from './pages/DataExplorerPage'
import ModelPerformancePage from './pages/ModelPerformancePage'
import OverviewPage from './pages/OverviewPage'
import RetentionIntelligencePage from './pages/RetentionIntelligencePage'
import RevenueInsightsPage from './pages/RevenueInsightsPage'
import SegmentationPage from './pages/SegmentationPage'
import { fetchFilterOptions, fetchHealth } from './services/api'

export default function App() {
  const [activePage, setActivePage] = useState('overview')
  const [health, setHealth] = useState(null)
  const [filterOptions, setFilterOptions] = useState(null)

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth({ status: 'offline', total_records: 0 }))

    fetchFilterOptions()
      .then(setFilterOptions)
      .catch(() => setFilterOptions(null))
  }, [])

  const renderPage = () => {
    switch (activePage) {
      case 'overview':
        return <OverviewPage filterOptions={filterOptions} />
      case 'customer-analytics':
        return <CustomerAnalyticsPage filterOptions={filterOptions} />
      case 'churn-analysis':
        return <ChurnAnalysisPage filterOptions={filterOptions} />
      case 'segmentation':
        return <SegmentationPage />
      case 'predictions':
        return <ChurnPredictionsPage />
      case 'risk-explorer':
        return <CustomerRiskExplorerPage filterOptions={filterOptions} />
      case 'retention':
        return <RetentionIntelligencePage />
      case 'revenue':
        return <RevenueInsightsPage />
      case 'model-performance':
        return <ModelPerformancePage />
      case 'data-explorer':
        return <DataExplorerPage filterOptions={filterOptions} />
      default:
        return <OverviewPage filterOptions={filterOptions} />
    }
  }

  return (
    <Layout activePage={activePage} onNavigate={setActivePage} health={health}>
      {renderPage()}
    </Layout>
  )
}
