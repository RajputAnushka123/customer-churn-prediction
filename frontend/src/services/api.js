import axios from 'axios'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL !== undefined
    ? import.meta.env.VITE_API_BASE_URL
    : import.meta.env.DEV
      ? 'http://localhost:8000'
      : ''

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
})

export function extractApiError(error) {
  if (error?.response?.data?.detail) {
    return typeof error.response.data.detail === 'string'
      ? error.response.data.detail
      : JSON.stringify(error.response.data.detail)
  }
  if (error?.message) {
    return error.message
  }
  return 'An unexpected API error occurred.'
}

function cleanParams(params = {}) {
  const cleaned = {}
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'All') {
      cleaned[key] = value
    }
  })
  return cleaned
}

export async function fetchHealth() {
  const { data } = await apiClient.get('/health')
  return data
}

export async function fetchFilterOptions() {
  const { data } = await apiClient.get('/api/filters/options')
  return data
}

export async function fetchOverview(filters = {}) {
  const { data } = await apiClient.get('/api/overview', {
    params: cleanParams(filters),
  })
  return data
}

export async function fetchCustomerAnalytics(filters = {}) {
  const { data } = await apiClient.get('/api/analytics/customers', {
    params: cleanParams(filters),
  })
  return data
}

export async function fetchChurnAnalysis(filters = {}) {
  const { data } = await apiClient.get('/api/analytics/churn', {
    params: cleanParams(filters),
  })
  return data
}

export async function fetchSegmentation(segmentId = 'high_value', limit = 25) {
  const { data } = await apiClient.get('/api/segmentation', {
    params: { segment_id: segmentId, limit },
  })
  return data
}

export async function fetchRevenueInsights() {
  const { data } = await apiClient.get('/api/revenue')
  return data
}

export async function predictSingleCustomer(payload) {
  const { data } = await apiClient.post('/api/predict', payload)
  return data
}

export async function predictBatchCsv(file) {
  const formData = new FormData()
  formData.append('file', file)
  const { data } = await apiClient.post('/api/predict/batch', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

export async function fetchCustomerRiskList(params = {}) {
  const { data } = await apiClient.get('/api/customers/risk', {
    params: cleanParams(params),
  })
  return data
}

export async function fetchCustomerDetail(customerId) {
  const { data } = await apiClient.get(`/api/customers/${encodeURIComponent(customerId)}`)
  return data
}

export async function fetchRetentionIntelligence() {
  const { data } = await apiClient.get('/api/retention')
  return data
}

export async function createRetentionAction(payload) {
  const { data } = await apiClient.post('/api/retention/actions', payload)
  return data
}

export async function updateRetentionActionStatus(actionId, status) {
  const { data } = await apiClient.patch(`/api/retention/actions/${actionId}`, { status })
  return data
}

export async function fetchModelPerformance() {
  const { data } = await apiClient.get('/api/model/performance')
  return data
}

export async function fetchDatasetOverview() {
  const { data } = await apiClient.get('/api/data/overview')
  return data
}

export async function fetchDatasetPreview(params = {}) {
  const { data } = await apiClient.get('/api/data/preview', {
    params: cleanParams(params),
  })
  return data
}

export function getExportCsvUrl(filters = {}) {
  const params = new URLSearchParams(cleanParams(filters)).toString()
  return `${API_BASE_URL}/api/data/export${params ? `?${params}` : ''}`
}
