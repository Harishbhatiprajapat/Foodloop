# FOODLOOP Database Documentation

FOODLOOP uses **PostgreSQL 16.4** with the **PostGIS 3.4** spatial extension and **Drizzle ORM** (`drizzle-orm` / `drizzle-kit`), centralized inside `packages/database`.

---

## 1. Entity Relationship Overview

```text
USERS (DONOR, NGO, VOLUNTEER, ADMIN)
  ├──< DONORS ──< FOOD_LISTINGS ──< FOOD_IMAGES
  ├──< NGOS ────< RESERVATIONS >── FOOD_LISTINGS
  └──< VOLUNTEERS ──< PICKUPS >── RESERVATIONS
                         │
                         ├──< PICKUP_EVENTS
                         └── IMPACT_RECORDS (created strictly on verified delivery)
USERS ──< NOTIFICATIONS
USERS ──< AUDIT_LOGS
USERS ──< REFRESH_TOKENS / PASSWORD_RESET_TOKENS
```

---

## 2. Tables Reference (15 Tables)

| Table | Purpose | Key Columns & Constraints |
|---|---|---|
| `users` | Authentication identities & roles | `id` (UUID PK), `email` (unique), `password_hash`, `role` (`DONOR`/`NGO`/`VOLUNTEER`/`ADMIN`), `avatar_url`, `is_active` |
| `donors` | Commercial donor stations | `user_id` (unique FK `restrict`), `business_name`, `business_type`, `fssai_license_number`, `location` (`geography(Point,4326)`), `verification_status` |
| `ngos` | Shelter & food bank partners | `user_id` (unique FK `restrict`), `registration_number`, `darpan_id`, `service_radius_km`, `ngo_capacity_meals_per_day`, `food_requirements` (JSONB), `location` |
| `volunteers` | Dispatch courier fleet | `user_id` (unique FK `restrict`), `vehicle_type`, `is_available`, `thermal_transport_capable`, `address`, `service_area`, `service_radius_km`, `current_location` |
| `food_listings` | Published surplus food batches | `donor_id` (FK `restrict`), `food_category`, `storage_requirement`, `quantity`, `remaining_quantity`, `expiry_at`, `location`, `is_urgent`, `status` + quantity/expiry check constraints |
| `food_images` | Listing media attachments | `listing_id` (FK `cascade`), `image_url`, `is_primary` |
| `reservations` | NGO batch claims | `listing_id`, `ngo_id`, `reserved_quantity > 0`, `status` |
| `pickups` | Courier assignments & handoff state | `reservation_id`, `volunteer_id`, `pickup_otp_hash`, `delivery_otp_hash`, `pickup_verified_at`, `delivery_verified_at`, `pickup_status`, `estimated_distance_km` |
| `pickup_events` | Telemetry & temperature logs | `pickup_id`, `event_type`, `latitude`, `longitude`, `temperature_celsius`, `notes` |
| `notifications` | User alerts & deep links | `user_id`, `title`, `message`, `notification_type`, `action_url`, `metadata` (JSONB), `is_read`, `read_at` |
| `impact_records` | Delivery-verified sustainability ledger | `listing_id`, `reservation_id` (unique), `meals_saved`, `food_weight_kg`, `estimated_co2_avoided_kg`, `water_saved_liters`, `calculation_method` |
| `audit_logs` | Immutable governance trail | `user_id` (`set null`), `action`, `entity_type`, `entity_id`, `ip_address`, `metadata` |
| `ratings_reviews` | Post-delivery quality scores | `reservation_id`, `reviewer_user_id`, `target_donor_id`, `target_volunteer_id`, `rating` |
| `refresh_tokens` | Rotated session token hashes | `user_id`, `token_hash`, `expires_at`, `revoked_at`, `replaced_by_token_id` |
| `password_reset_tokens` | Short-lived reset token hashes | `user_id`, `token_hash`, `expires_at`, `used_at` |

---

## 3. PostGIS & Indexing Strategy

- **Spatial Indexes (`GIST`):** Created on `donors.location`, `ngos.location`, `volunteers.current_location`, and `food_listings.location` using WGS 84 (`SRID 4326` `geography(Point, 4326)`).
- **Composite Operational Indexes:**
  - `food_listings_status_expiry_idx` on `(status, expiry_at)` for discovery & expiry queries.
  - `reservations_listing_status_idx` on `(listing_id, status)` for active reservation lookups.
  - `notifications_user_read_idx` on `(user_id, is_read)` for unread notification counts.
  - `audit_logs_created_at_idx` & `impact_records_recorded_at_idx` for time-series analytics.
- **Geospatial Functions (`packages/database/src/geo/index.ts`):**
  - `findDonorsWithinRadius`
  - `findNgosWithinRadius`
  - `findAvailableListingsNearLocation` (filtering category, dietary tags, search term, expiry urgency, min quantity, and sorting by distance/expiry/quantity)
  - `findAvailableVolunteersNearLocation` (respecting thermal capability flag)
  - `calculateDistance` (`ST_Distance` in meters)

---

## 4. Concurrency & Data Integrity Guarantees

- **Row-Level Locking (`ReservationsService.create` & `cancel`):** Acquires `SELECT ... FOR UPDATE OF fl` (and `FOR UPDATE OF r, fl` on cancellation) inside a PostgreSQL transaction so concurrent NGO requests cannot over-book `remaining_quantity`.
- **Credential & OTP Security:** Passwords use `bcrypt` (12 salt rounds); refresh/reset tokens use SHA-256 hashes; pickup and delivery 6-digit OTPs are salted SHA-256 hashes (`sha256:<salt>:<digest>`) verified via `timingSafeEqual` and stripped from API responses.
- **History Retention:** Critical foreign keys on `food_listings`, `reservations`, `pickups`, and `impact_records` use `onDelete: 'restrict'` to prevent accidental erasure of verified ecological and financial audit records.
