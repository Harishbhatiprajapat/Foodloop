# FOODLOOP Environmental & Nutritional Impact Methodology

Every metric rendered on `/impact` and across the Donor, NGO, Volunteer, and Admin dashboards is queried directly from PostgreSQL (`impact_records`, `pickups`, `reservations`, `food_listings`, `donors`, `ngos`, `volunteers`, and `users`).

---

## 1. Strict Delivery-Verification Gate

`impact_records` rows are **only created inside `PickupsService.verifyDelivery`** inside the atomic database transaction triggered when:

1. Donor pickup OTP has already been verified (`pickupVerifiedAt IS NOT NULL`), and
2. The volunteer or receiving NGO verifies the 6-digit delivery OTP (`deliveryOtpHash`), transitioning `pickups.pickup_status` to `COMPLETED` and `deliveryVerifiedAt` to the current timestamp.

Cancelled, expired, unreserved, or in-transit listings **never** generate impact entries.

---

## 2. Calculation Formulas & Standards (`IPCC_FOOD_WASTE_V2`)

Let $Q_{\text{reserved}}$ be the confirmed `reservations.reserved_quantity` portion count:

- **Meals Saved (`meals_saved`):**
  $$\text{Meals Saved} = \text{round}(Q_{\text{reserved}})$$

- **Food Weight Rescued (`food_weight_kg`):**
  $$\text{Weight (kg)} = \text{round}\big(Q_{\text{reserved}} \times 0.45,\; 2\big)$$
  - *Assumption:* $0.45\text{ kg}$ ($450\text{ g}$) per standard cooked meal portion, consistent with commercial catering and institutional meal-weight benchmarks.

- **Greenhouse Gas Emissions Avoided (`estimated_co2_avoided_kg`):**
  $$\text{CO}_2\text{e Avoided (kg)} = \text{round}\big(\text{Weight (kg)} \times 2.5,\; 2\big)$$
  - *Assumption:* $2.5\text{ kg CO}_2\text{e per kg}$ of rescued edible food reflects composite avoided landfill methane ($\text{CH}_4$) generation and displaced upstream agricultural/supply-chain emissions based on IPCC Food Waste & WRAP emission factors.
  - Metric tons displayed on `/impact`: $\text{CO}_2\text{e (MT)} = \text{round}(\sum \text{CO}_2\text{e kg} / 1000,\; 2)$.

- **Embedded Water Preserved (`water_saved_liters`):**
  $$\text{Water Saved (L)} = \text{round}\big(\text{Weight (kg)} \times 1200\big)$$
  - *Assumption:* $1{,}200\text{ L per kg}$ represents the average agricultural blue + green freshwater footprint embodied in cooked mixed meals, grains, vegetables, and bakery staples.

---

## 3. PostgreSQL Aggregations

- **Overview Metrics:** `GET /api/v1/impact/metrics` aggregates sums over `impact_records`, counts completed deliveries (`pickups.pickup_status = 'COMPLETED' AND delivery_verified_at IS NOT NULL`), and counts verified Donors, verified NGOs, and active Volunteers.
- **Public Analytics Charts:** `GET /api/v1/impact/analytics` computes:
  1. `mealsOverTime`: `DATE(recorded_at)` time series.
  2. `foodByCategory`: `impact_records` joined with `food_listings` grouped by `food_category`.
  3. `co2OverTime`: daily + cumulative running `estimated_co2_avoided_kg`.
  4. `monthlyDonationTrends`: monthly `food_listings` published vs `impact_records` rescued.
  5. `topDonors`: top 6 contributors joined with `donors`.
  6. `topCities`: city totals normalized from `food_listings.pickup_address` / `donors.address`.
- **Role-Scoped Analytics:** `GET /api/v1/impact/role/{donor|ngo|volunteer|admin}` computes user/role-scoped KPIs, distance covered from `pickups.estimated_distance_km`, user growth over time, and audit activity.
