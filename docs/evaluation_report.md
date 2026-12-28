# DemandWise — Empirical Evaluation Report (Project MDS-07)

## 1. Summary

This report gives the results of the DemandWise benchmark run on the sample retail hierarchy (77 series) with a 14-day forecast horizon.

Every number below is copied from `artifacts/experiments/benchmark_results.json` (run of 2026-12-11). To reproduce them:

```powershell
python -m demandwise.experiments.benchmark
```

If the data loaded in the app is different from the data the benchmark used, the Overview page shows a warning asking for a re-run.

---

## 2. Dataset & Experimental Setup

- **Dataset:** `data/sample/retail_hierarchy.csv`, deterministic synthetic retail data: 180 days (2025-07-01 to 2025-12-27), 10,800 rows.
- **Hierarchy (m = 77 series, k = 60 bottom series):**
  - 1 total
  - 5 regions (`North`, `South`, `East`, `West`, `Central`)
  - 6 categories (`Beverages`, `Dairy`, `Grocery`, `Household`, `Personal Care`, `Snacks`)
  - 5 stores (`ST001`–`ST005`, one per region)
  - 60 bottom series: 12 SKUs (`SKU0001`–`SKU0012`, two per category) × 5 stores
- **Temporal split:** the first 152 days for training, then 14 held-out days for evaluation.

---

## 3. Experiment 1: Base Forecasting Model Accuracy (total series)

| Model | Total MAE | Total RMSE | Total MASE | Total WAPE | Avg Bottom MAE | Runtime (s) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Naive | 63.93 | 72.06 | 1.858 | 9.28% | 4.04 | 0.015 |
| Seasonal Naive (m = 7) | 24.79 | 31.05 | 0.720 | 3.60% | 3.85 | 0.004 |
| Croston SBA | 33.34 | 43.57 | 0.969 | 4.84% | **2.81** | 0.055 |
| **Exponential Smoothing** | **20.83** | **23.84** | **0.605** | **3.02%** | 2.91 | 7.805 |
| LightGBM | 43.38 | 54.06 | 1.261 | 6.30% | 2.98 | 3.551 |

### Findings

- Exponential Smoothing was the most accurate model on the total series (MASE 0.605, WAPE 3.02%).
- Croston SBA had the lowest average error on the bottom series (MAE 2.81), as expected for intermittent SKU-store demand.
- Seasonal Naive was a strong, almost free baseline (MASE 0.720). LightGBM did worse than it on this short history.

---

## 4. Experiment 2: Hierarchical Forecast Reconciliation (LightGBM base forecasts)

| Method | Coherent? | Max Coherence Error | Mean Coherence Error | Total MAE | Avg Bottom MAE | Total WAPE |
| :--- | :---: | ---: | ---: | ---: | ---: | ---: |
| Unreconciled | No | 28.14 units | 1.56 units | 43.38 | 2.98 | 6.30% |
| **Bottom-Up** | Yes | 0 | 0 | **41.15** | 2.98 | **5.97%** |
| Top-Down (proportions) | Yes | 0 | 0 | 43.38 | **2.77** | 6.30% |
| MinT Shrinkage | Yes | 0 | 0 | 43.63 | 2.99 | 6.33% |

### Findings

- Unreconciled forecasts disagreed by up to 28.14 units between levels. All three reconciliation methods removed this completely (coherence error 0).
- Bottom-Up was also the most accurate at the top: total WAPE fell from 6.30% to 5.97%.
- Top-Down gave the lowest bottom-level error (2.77).
- MinT Shrinkage was coherent but not more accurate than Bottom-Up on this dataset.

---

## 5. Experiment 3: Probabilistic Interval Calibration

| Method | Nominal Level | Empirical Coverage | Coverage Error | Mean Width | Winkler Score |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Residual Bootstrap | 80% | 26.0% | −54.0 pts | 4.27 | 50.70 |
| Residual Bootstrap | 95% | 37.7% | −57.3 pts | 6.69 | 156.84 |
| **Split Conformal** | 80% | **85.1%** | +5.1 pts | 24.57 | **30.42** |
| **Split Conformal** | 95% | **92.9%** | −2.1 pts | 37.40 | **42.97** |

### Findings

- Residual bootstrap intervals were far too narrow: at 95% nominal they held only 37.7% of actual sales.
- Split Conformal came close to the target at both levels (85.1% at 80%, 92.9% at 95%). Its Winkler score, which charges for width and for misses, was much lower (42.97 against 156.84 at 95%).

---

## 6. Experiment 4: Inventory Policy Simulation

Normal demand:

| Policy | Total Demand | Fulfilled | Lost Sales | Fill Rate | Stockout Days | Orders | Holding Cost | Stockout Cost | Total Cost |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline (s, S) | 159.0 | 107.9 | 51.1 | 67.83% | 5 | 1 | 3.07 | 639.29 | **657.35** |
| Forecast-Driven | 159.0 | 107.9 | 51.1 | 67.83% | 5 | 1 | 3.09 | 639.29 | 657.38 |
| Uncertainty-Aware | 159.0 | 107.9 | 51.1 | 67.83% | 5 | 1 | 3.24 | 639.29 | 657.53 |

Stress test (demand spikes and zero-inflation):

| Policy | Total Demand | Fulfilled | Fill Rate | Orders | Holding Cost | Ordering Cost | Total Cost |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline (s, S) | 118.0 | 118.0 | 100.0% | 1 | 4.08 | 15.00 | **19.08** |
| Forecast-Driven | 118.0 | 118.0 | 100.0% | 2 | 5.48 | 30.00 | 35.48 |
| Uncertainty-Aware | 118.0 | 118.0 | 100.0% | 1 | 5.70 | 15.00 | 20.70 |

Costs are in the simulator's cost units (shown as ₹ in the app).

### Findings

- In this run all three policies reached the same fill rate (67.83% normally, 100% under stress), so the safety-stock rule made no difference to service.
- The baseline policy was cheapest in both scenarios. Uncertainty-Aware cost 8.5% more than baseline under stress (20.70 against 19.08), because it held more stock. Forecast-Driven placed a second order and cost the most.
- The simulated item and period are short (159 units of demand), so these results are a demonstration of the simulator, not evidence that one policy is better in general.
