# DemandWise — 5-to-8 Minute Capstone Presentation & Demo Script

**Project ID:** MDS-07  
**Official Project Title:** Hierarchical Demand Forecasting with Probabilistic Reconciliation and Inventory Decisions  
**Product Name:** DemandWise  
**Audience:** Capstone evaluation committee and academic supervisors  

All figures below come from `artifacts/experiments/benchmark_results.json` (the sample dataset, 14-day horizon). If you re-run the benchmark, check the numbers on screen before presenting.

---

## Walkthrough

### 0:00 - 1:00 | Introduction & the problem
*(Screen: sign-in page, then sign in. You land on **Overview**.)*
> *"Good morning, respected committee members. Today I am presenting **DemandWise**, my M.Sc. Data Science Semester III capstone project.*
>
> *In retail, if every store forecasts its own products independently, the store forecasts almost never add up to the regional or national forecast. This is called **forecast incoherence**. Point forecasts also hide risk: too much stock ties up money, too little loses sales. DemandWise connects hierarchical forecasting, calibrated uncertainty and inventory decisions in one application."*
>
> *(Point at the planning workflow card.)* *"The Overview page shows the six planning steps and who did each one. Every action is recorded under the user's name."*

---

### 1:00 - 2:30 | Data and the summing matrix
*(Screen: **Data** page.)*
> *"The sample data is 180 days of sales for 12 products in 5 stores: 60 bottom-level series. Adding them up by store, category, region and total gives 77 series. DemandWise represents this with the summing matrix $S \in \{0, 1\}^{77 \times 60}$, where $y_t = S b_t$.*
>
> *Every upload passes schema and quality checks before it is used: required columns, types, duplicates and negative quantities."*

---

### 2:30 - 4:00 | Forecasting and incoherence
*(Screen: **Forecast**, then **Model Evaluation**, then **Reconciliation**.)*
> *"DemandWise offers five models: Naive, Seasonal Naive, Croston's SBA for intermittent demand, Holt-Winters Exponential Smoothing and LightGBM. On the total series Exponential Smoothing was the most accurate, with a MASE of 0.605 and WAPE of 3.02%. Croston SBA had the lowest error on the bottom series.*
>
> *Forecast each series independently, though, and the levels disagree by up to **28.14 units**. Bottom-Up, Top-Down and MinT reconciliation all bring that to **exactly zero**. Bottom-Up also improved accuracy at the top, from 6.30% to 5.97% WAPE."*

---

### 4:00 - 5:30 | Calibrated uncertainty
*(Screen: **Uncertainty** page.)*
> *"A forecast range is only useful if it holds the stated share of outcomes. At a nominal 95%, the residual bootstrap ranges held only **37.7%** of actual sales: far too narrow.*
>
> *Split Conformal Prediction gives distribution-free, finite-sample coverage guarantees. Its 95% ranges held **92.9%** of actual sales, and its Winkler score, which penalises both width and misses, was 42.97 against 156.84 for the bootstrap."*

---

### 5:30 - 7:00 | Inventory decisions
*(Screen: **Inventory** page. Move the lead-time and service-level sliders.)*
> *"The inventory simulator runs a day-by-day $(s, S)$ policy with lead times, holding, ordering and stockout costs. It compares a baseline policy, a forecast-driven policy and an uncertainty-aware policy that sizes safety stock from the conformal range.*
>
> *I want to be honest about this result: in the benchmark run all three policies reached the same fill rate, and the baseline was cheapest. Under the stress test the uncertainty-aware policy cost 8.5% more than the baseline. The simulated item and period are short, so this shows how the decision can be tested, not that one policy always wins."*

---

### 7:00 - 8:00 | Governance and conclusion
*(Screen: **Audit Trail**, then **Drift & Monitoring**.)*
> *"Every data load, forecast, reconciliation, simulation and approval goes into a SQLite audit log in which each record carries a SHA-256 hash chained to the previous one. This page re-checks the whole chain. Drift & Monitoring tracks the Population Stability Index and the tracking signal to spot changes in demand and forecast bias.*
>
> *The code is covered by 96 automated tests, and the application can be hosted as a single Docker service.*
>
> *Thank you. I welcome your questions."*
