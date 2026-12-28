# DemandWise Data Dictionary & Dataset Provenance

## 1. Overview
The dataset powering **DemandWise** is a deterministic, synthetic retail dataset structured specifically for **hierarchical time-series forecasting, probabilistic reconciliation, and inventory decision simulation**.

Synthetic data generation is used to provide:
1. Complete ground-truth transparency for evaluating coherence error, empirical coverage, and inventory policy optimality.
2. Controllable demand features (smooth, seasonal, and Croston-type intermittent demand).
3. Realistic retail hierarchy constraints without privacy, NDA, or commercial data-sharing restrictions.

---

## 2. Hierarchy Structure

The sample file `data/sample/retail_hierarchy.csv` holds 180 days (2025-07-01 to 2025-12-27) of daily sales: 10,800 rows.

```
                         [Total]
                            |
   +-----------+------------+------------+-----------+
 [North]    [South]      [East]       [West]    [Central]      5 regions
   |           |            |            |           |
 [ST001]    [ST002]      [ST003]      [ST004]    [ST005]       5 stores (one per region)
   |           |            |            |           |
   12 SKUs at every store: SKU0001 ... SKU0012                 60 bottom series
   (two per category: Beverages, Dairy, Grocery,
    Household, Personal Care, Snacks)
```

| Level | Series |
| :--- | ---: |
| Total | 1 |
| Region | 5 |
| Category (across all stores) | 6 |
| Store | 5 |
| Bottom (SKU × store) | 60 |
| **All series (m)** | **77** |

The summing matrix is $S \in \{0, 1\}^{77 \times 60}$. An uploaded dataset may have any number of SKUs, stores, categories and regions; the hierarchy is built from the data.

---

## 3. Data Dictionary

| Column Name | Data Type | Mandatory | Description / Constraints | Example |
| :--- | :--- | :--- | :--- | :--- |
| `date` | Date (`YYYY-MM-DD`) | Yes | Calendar date of the sales. | `2025-07-01` |
| `sku_id` | String | Yes | Product identifier. | `SKU0001` |
| `category` | String | Yes | Category of the product. | `Grocery` |
| `store_id` | String | Yes | Store identifier. | `ST001` |
| `region` | String | Yes | Region of the store. | `North` |
| `units_sold` | Number | Yes | Units sold that day ($\ge 0$). | `9` |
| `unit_price` | Number | Yes | Selling price per unit in ₹ ($> 0$). | `129.35` |
| `unit_cost` | Number | Yes | Cost per unit in ₹ ($> 0$). | `99.62` |
| `inventory_on_hand` | Number | No | Stock at the start of the day. | `85` |
| `lead_time_days` | Integer | No | Supplier lead time in days. | `5` |
| `is_promotion` | 0/1 | No | A promotion was running. | `1` |
| `is_holiday` | 0/1 | No | Holiday or holiday eve. | `0` |

The sample file contains only the eight mandatory columns. Each row must be unique for (`date`, `sku_id`, `store_id`).

---

## 4. Demand Generation Assumptions
- **Smooth SKUs:** Gaussian fluctuations around steady baseline with mild weekend multiplier ($1.35\times$).
- **Seasonal SKUs:** Strong day-of-week profile (Friday/Saturday peak) plus annual trigonometric wave.
- **Intermittent SKUs:** Bernoulli arrival process ($p=0.25$) paired with Gamma-distributed burst sizes, modeling slow-moving or bulky goods.
- **Promotional Lift:** $+30\%$ to $+50\%$ volume increase during active promotions.
- **Supply Disruptions / Spikes:** $1\%$ Bernoulli trigger producing $2.5\times - 4\times$ demand bursts.
- **Stock Tracking:** Continuous depletion based on actual sales with simulated periodic review reorders.
