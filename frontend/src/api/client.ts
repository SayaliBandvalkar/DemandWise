/**
 * DemandWise API Client
 */

import {
  AuditLogRecord,
  AuditVerification,
  BenchmarkResults,
  MonthlyTrendPoint,
  CalibrationResponse,
  DataQualityResult,
  DatasetSummary,
  DriftResponse,
  ForecastResponse,
  HierarchySummary,
  InventorySimResponse,
  ReconciliationResponse,
  SummingMatrixData,
} from '../types';

import { SessionUser, authHeader, clearSession } from '../auth/session';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

/** A 401 on any call except sign-in means the session ended: sign the user out. */
function handleUnauthorized(resp: Response, endpoint: string) {
  if (resp.status === 401 && !endpoint.startsWith('/auth/login')) clearSession(true);
}

async function fetchJson<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}${endpoint}`;
  const resp = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers: {
      ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
      ...authHeader(),
      ...options?.headers,
    },
  });

  if (!resp.ok) {
    handleUnauthorized(resp, endpoint);
    const errorText = await resp.text();
    let parsedError = errorText;
    try {
      const errObj = JSON.parse(errorText);
      parsedError = errObj.detail || errorText;
    } catch {
      // Keep raw
    }
    throw new Error(resp.status === 401 || resp.status === 403 ? String(parsedError) : `API Error [${resp.status}]: ${parsedError}`);
  }

  if (resp.status === 204) return undefined as T;
  return resp.json();
}

export type AccountRole = 'admin' | 'user';

export interface Account {
  username: string;
  name: string;
  role: AccountRole;
  role_label: string;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
}

export interface WorkflowStep {
  key: 'data' | 'forecast' | 'reconcile' | 'uncertainty' | 'inventory' | 'decision';
  title: string;
  done: boolean;
  last_at: string | null;
  last_by: string | null;
  last_action: string | null;
}

export interface DecisionPayload {
  sku_id: string;
  store_id: string;
  policy: 'Baseline' | 'Forecast Driven' | 'Uncertainty Aware';
  target_service_level: number;
  total_cost: number;
  fill_rate_pct: number;
  note?: string;
}

export const api = {
  // Authentication
  login: (username: string, password: string) =>
    fetchJson<{ access_token: string; expires_at: number; user: SessionUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  register: (username: string, name: string, password: string) =>
    fetchJson<{ access_token: string; expires_at: number; user: SessionUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, name, password }),
    }),
  me: () => fetchJson<SessionUser>('/auth/me'),

  // Users (administrators only)
  listUsers: () => fetchJson<Account[]>('/users'),
  createUser: (body: { username: string; name: string; password: string; role: AccountRole }) =>
    fetchJson<Account>('/users', { method: 'POST', body: JSON.stringify(body) }),
  updateUser: (username: string, body: { username?: string; name?: string; role?: AccountRole; password?: string }) =>
    fetchJson<Account>(`/users/${encodeURIComponent(username)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteUser: (username: string) =>
    fetchJson<void>(`/users/${encodeURIComponent(username)}`, { method: 'DELETE' }),

  // Planning workflow
  getWorkflowStatus: () => fetchJson<{ steps: WorkflowStep[]; completed: number; since: string | null }>('/workflow/status'),
  recordDecision: (payload: DecisionPayload) =>
    fetchJson<{ id: number; timestamp: string; actor: string; action: string }>('/workflow/decisions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Datasets
  getDatasetSummary: () => fetchJson<DatasetSummary>('/datasets'),
  getDatasetTrend: () => fetchJson<MonthlyTrendPoint[]>('/datasets/trend'),
  getDataQuality: () => fetchJson<DataQualityResult>('/datasets/quality'),
  generateDemo: (numSkus: number, numStores: number, numRegions: number, randomSeed = 42) =>
    fetchJson<DatasetSummary>('/datasets/generate-demo', {
      method: 'POST',
      body: JSON.stringify({
        num_skus: numSkus,
        num_stores: numStores,
        num_regions: numRegions,
        random_seed: randomSeed,
      }),
    }),
  uploadDataset: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const resp = await fetch(`${API_BASE}/datasets/upload`, {
      method: 'POST',
      body: formData,
      headers: authHeader(),
    });
    if (!resp.ok) {
      handleUnauthorized(resp, '/datasets/upload');
      const errorText = await resp.text();
      let message = errorText;
      try {
        const detail = JSON.parse(errorText).detail;
        if (typeof detail === 'string') message = detail;
        else if (detail?.issues?.length) {
          message = detail.issues
            .filter((i: { severity: string }) => i.severity === 'ERROR')
            .map((i: { message: string }) => i.message)
            .join('; ') || 'Validation failed';
        }
      } catch {
        // keep raw text
      }
      throw new Error(`Upload rejected [${resp.status}]: ${message}`);
    }
    return resp.json();
  },

  // Hierarchy
  getHierarchySummary: () => fetchJson<HierarchySummary>('/hierarchy'),
  getSummingMatrix: () => fetchJson<SummingMatrixData>('/hierarchy/summing-matrix'),

  // Forecasting
  getModels: () => fetchJson<string[]>('/forecasts/models'),
  generateForecast: (seriesName: string, modelName: string, horizon: number) =>
    fetchJson<ForecastResponse>('/forecasts', {
      method: 'POST',
      body: JSON.stringify({
        series_name: seriesName,
        model_name: modelName,
        horizon,
      }),
    }),

  // Reconciliation
  runReconciliation: (baseModelName: string, horizon: number) =>
    fetchJson<ReconciliationResponse>('/reconciliation', {
      method: 'POST',
      body: JSON.stringify({
        base_model_name: baseModelName,
        horizon,
      }),
    }),

  // Uncertainty & Calibration
  evaluateCalibration: (seriesName: string, horizon: number) =>
    fetchJson<CalibrationResponse>('/calibration/evaluate', {
      method: 'POST',
      body: JSON.stringify({
        series_name: seriesName,
        horizon,
      }),
    }),

  // Inventory
  simulateInventory: (params: {
    sku_id: string;
    store_id: string;
    lead_time_days: number;
    review_period_days: number;
    target_service_level: number;
    holding_cost_daily: number;
    stockout_penalty: number;
    ordering_cost: number;
  }) =>
    fetchJson<InventorySimResponse>('/inventory/simulations', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  // Evaluations & Benchmarks
  getBenchmarks: () => fetchJson<BenchmarkResults>('/evaluations/benchmark'),

  // Monitoring & Audit
  getDrift: (seriesName = 'Total') =>
    fetchJson<DriftResponse>(`/monitoring/drift?series_name=${encodeURIComponent(seriesName)}`),
  getHealth: () => fetchJson<{ status: string; version: string }>('/health'),
  getAuditLogs: (limit = 50) => fetchJson<AuditLogRecord[]>(`/monitoring/audit?limit=${limit}`),
  verifyAuditChain: () => fetchJson<AuditVerification>('/monitoring/audit/verify'),
};
