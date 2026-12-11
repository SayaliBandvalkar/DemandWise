/**
 * DemandWise TypeScript Data Types & Schemas
 */

export interface DatasetSummary {
  name: string;
  file_path: string;
  total_records: number;
  num_skus: number;
  num_stores: number;
  num_categories: number;
  num_regions: number;
  date_min: string;
  date_max: string;
  zero_demand_percentage: number;
  total_revenue: number;
  total_units: number;
  source_name: string;
  total_cost: number;
  gross_margin_pct: number;
}

export interface MonthlyTrendPoint {
  month: string; // YYYY-MM
  units: number;
  revenue: number;
  days: number;
}

export interface DataQualityIssue {
  severity: 'ERROR' | 'WARNING' | 'INFO';
  field?: string;
  message: string;
  count?: number;
}

export interface DataQualityResult {
  is_valid: boolean;
  total_records: number;
  num_skus: number;
  num_stores: number;
  num_categories: number;
  num_regions: number;
  missing_dates_count: number;
  duplicate_rows_count: number;
  negative_quantity_count: number;
  zero_demand_percentage: number;
  missing_values: Record<string, number>;
  issues: DataQualityIssue[];
}

export interface HierarchySummary {
  m_total_series: number;
  k_bottom_series: number;
  levels: string[];
  regions: string[];
  stores: string[];
  categories: string[];
  bottom_series: string[];
  all_series: string[];
  level_map: Record<string, string>;
}

export interface SummingMatrixData {
  shape: [number, number];
  series_names: string[];
  bottom_names: string[];
  non_zero_coordinates: [number, number][];
}

export interface PointForecastPoint {
  date: string;
  actual?: number | null;
  forecast: number;
}

export interface ModelAccuracyMetrics {
  mae: number;
  rmse: number;
  mase: number;
  rmsse: number;
  bias: number;
  norm_bias_pct: number;
  wape_pct: number;
}

export interface ForecastResponse {
  series_name: string;
  model_name: string;
  horizon: number;
  train_end_date: string;
  test_start_date: string;
  metrics: ModelAccuracyMetrics;
  predictions: PointForecastPoint[];
  historical_tail: { date: string; demand: number }[];
}

export interface ReconciliationMethodSummary {
  method: string;
  is_coherent: boolean;
  max_coherence_error: number;
  mean_coherence_error: number;
  total_series_mae: number;
  avg_bottom_mae: number;
  total_wape_pct: number;
}

export interface ReconciliationResponse {
  horizon: number;
  base_model: string;
  methods: ReconciliationMethodSummary[];
  top_level_comparison: Record<string, any>[];
}

export interface CalibrationMetricRow {
  method: string;
  nominal_level: number;
  empirical_coverage: number;
  coverage_error: number;
  mean_width: number;
  winkler_score: number;
}

export interface IntervalPoint {
  date: string;
  actual: number;
  point_forecast: number;
  lower_80: number;
  upper_80: number;
  lower_95: number;
  upper_95: number;
}

export interface CalibrationResponse {
  series_name: string;
  horizon: number;
  summary_metrics: CalibrationMetricRow[];
  conformal_intervals: IntervalPoint[];
  bootstrap_intervals: IntervalPoint[];
}

export interface DailyInventoryStep {
  day_idx: number;
  date: string;
  starting_stock: number;
  orders_arrived: number;
  actual_demand: number;
  fulfilled_units: number;
  lost_sales: number;
  ending_stock: number;
  pipeline_stock: number;
  order_placed: boolean;
  order_quantity: number;
  holding_cost: number;
  stockout_cost: number;
  total_cost: number;
}

export interface PolicySummary {
  policy: string;
  total_demand: number;
  fulfilled_units: number;
  lost_sales: number;
  fill_rate_pct: number;
  stockout_days: number;
  orders_placed: number;
  holding_cost: number;
  stockout_cost: number;
  ordering_cost: number;
  total_cost: number;
}

export interface InventorySimResponse {
  sku_id: string;
  store_id: string;
  horizon_days: number;
  policies_summary: PolicySummary[];
  daily_trajectory: DailyInventoryStep[];
}

export interface DriftResponse {
  series_name: string;
  psi_value: number;
  psi_alert_level: 'STABLE' | 'MODERATE' | 'SIGNIFICANT';
  max_tracking_signal: number;
  tracking_signal_alert: boolean;
  summary: string;
  tracking_signal_model: string;
  tracking_signal_window_days: number;
}

export interface AblationStressRow {
  Policy: string;
  'Total Demand': number;
  'Fulfilled Units': number;
  'Lost Sales': number;
  'Fill Rate (%)': number;
  'Stockout Days': number;
  'Orders Placed': number;
  'Holding Cost ($)': number;
  'Stockout Cost ($)': number;
  'Ordering Cost ($)': number;
  'Total Cost ($)': number;
}

export interface AuditLogRecord {
  id: number;
  timestamp: string;
  event_type: string;
  action: string;
  status: string;
  actor: string;
  details: Record<string, unknown>;
  record_hash: string;
  prev_hash: string | null;
  hash_version: number; // 1 = legacy (unchained), 2 = hash-chained
}

export interface AuditChainIssue {
  record_id: number | null;
  problem: string;
}

export interface AuditVerification {
  valid: boolean;
  total_records: number;
  chained_records: number;
  legacy_records: number;
  head_hash: string;
  verified_at: string;
  issues: AuditChainIssue[];
  issues_truncated: boolean;
}

// ---------------------------------------------------------------------------
// Benchmark results (artifacts/experiments/benchmark_results.json)
// ---------------------------------------------------------------------------

export interface ModelBenchmarkRow {
  Model: string;
  Total_MAE: number;
  Total_RMSE: number;
  Total_MASE: number;
  Total_WAPE_Pct: number;
  Avg_Bottom_MAE: number;
  Runtime_Sec: number;
}

export interface ReconciliationBenchmarkRow {
  Method: string;
  Is_Coherent: boolean;
  Max_Coherence_Error: number;
  Mean_Coherence_Error: number;
  Total_Series_MAE: number;
  Avg_Bottom_MAE: number;
  Total_WAPE_Pct: number;
}

export interface CalibrationBenchmarkRow {
  Method: string;
  Nominal_Level: number;
  Empirical_Coverage: number; // fraction 0-1
  Coverage_Error: number;
  Mean_Width: number;
  Winkler_Score: number;
}

export interface BenchmarkResults {
  timestamp?: string;
  runtime_seconds?: number;
  dataset?: {
    path: string;
    total_series: number;
    bottom_series: number;
    horizon: number;
    train_days: number;
    test_days: number;
  };
  models_benchmark: ModelBenchmarkRow[];
  reconciliation_benchmark: ReconciliationBenchmarkRow[];
  calibration_summary: CalibrationBenchmarkRow[];
  inventory_benchmark: AblationStressRow[];
  ablation_stress_test: AblationStressRow[];
}
