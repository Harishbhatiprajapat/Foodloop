# FOODLOOP — Comprehensive Project Status & Implementation Roadmap

**Project:** FOODLOOP — Zero-Waste Food Sharing & Redistribution Platform (Zomato/Swiggy-inspired live surplus rescue)  
**Audit Date:** 2026-12-17  
**Repository Root:** `d:\IEEE IGNITE\zero`  
**Theme Preserved:** Forest Green (`forest-*`), Warm Cream (`cream-*`), Terracotta (`terracotta-*`) in `apps/web/tailwind.config.ts`

---

## 1. Existing Monorepo Architecture

```text
foodloop-monorepo/
├── apps/
│   ├── web/                  # Next.js 14 App Router frontend (23 pages, Forest Green & Cream UI)
│   └── api/                  # NestJS 10 REST + Socket.IO backend (/api/v1 + Swagger)
├── packages/
│   ├── database/             # Drizzle ORM schemas (12 tables), PostGIS helpers, migrations & seed
│   ├── shared-types/         # Canonical TS domain interfaces & enums
│   └── validation/           # Shared Zod schemas
├── infrastructure/
│   ├── docker-compose.yml    # postgis/postgis:16-3.4 + redis:7-alpine
│   └── .env.example
└── docs/
    └── architecture.md
```

---

## 2. Completed Features

### Monorepo & Tooling
- **Workspaces & TypeScript:** Configured across `@foodloop/web`, `@foodloop/api`, `@foodloop/database`, `@foodloop/shared-types`, and `@foodloop/validation` (`npm run typecheck`, `npm run build`, and `npm test` execute cleanly).
- **Shared Contracts:**
  - `packages/shared-types/src/index.ts`: Defines domain types (`UserRole`, `User`, `Donor`, `NGO`, `Volunteer`, `FoodListing`, `Reservation`, `Pickup`, `Notification`, `PlatformImpactMetrics`, `ApiResponse`).
  - `packages/validation/src/index.ts`: Defines Zod schemas (`CreateFoodListingSchema`, `RegisterUserSchema`, `LoginUserSchema`, `CreateReservationSchema`, `GeoLocationSchema`).

### Frontend Foundation (`apps/web`)
- **Design System & Layout Shell:**
  - Forest Green & Warm Cream theme tokens (`apps/web/tailwind.config.ts`, `apps/web/src/app/globals.css`).
  - Reusable UI primitives: `Button`, `Card`, `Badge`, `Input` (`apps/web/src/components/ui/`).
  - `Navbar.tsx`, `Footer.tsx`, and `DashboardShell.tsx` (responsive sidebar, role switcher, live `/api/v1/health` status indicator).
- **23 Route Pages Scaffolded with Realistic UI:**
  - Public: `/`, `/about`, `/how-it-works`, `/impact`
  - Auth: `/login`, `/register`
  - Donor: `/donor/dashboard`, `/donor/create-listing`, `/donor/listings`, `/donor/history`
  - NGO: `/ngo/dashboard`, `/ngo/discover`, `/ngo/reservations`, `/ngo/pickups`
  - Volunteer: `/volunteer/dashboard`, `/volunteer/tasks`, `/volunteer/history`
  - Admin: `/admin/dashboard`, `/admin/users`, `/admin/listings`, `/admin/verifications`
- **API Client Scaffolding:** `apps/web/src/lib/api-client.ts` (timeout handling, `Bearer` token injection from `localStorage`, error normalization), `apps/web/src/lib/api-services.ts` (typed service wrappers), and `apps/web/src/hooks/use-api.ts`.

### Backend Foundation (`apps/api`)
- **NestJS Modular Structure (14 modules):** `auth`, `users`, `donors`, `ngos`, `volunteers`, `food-listings`, `matching`, `reservations`, `pickups`, `notifications`, `impact`, `admin`, `common`, `config`, `database`.
- **Global Pipeline (`apps/api/src/main.ts`):** Global prefix `/api/v1`, CORS, `ValidationPipe`, `AllExceptionsFilter`, `LoggingInterceptor`, `TransformInterceptor`, and Swagger docs at `/api/v1/docs`.
- **Database Health Check (`GET /api/v1/health`):** `AppService` + `DatabaseService` execute real PostgreSQL (`SELECT version()`) and PostGIS (`SELECT PostGIS_Version()`) checks and report `connected`/`disconnected` without leaking credentials.
- **WebSocket Gateway Skeleton:** `apps/api/src/notifications/events.gateway.ts` initializes Socket.IO namespace `/events`.

### Database Infrastructure (`packages/database`)
- **12 Drizzle ORM Schemas + Relations:** `users`, `donors`, `ngos`, `volunteers`, `food_listings`, `food_images`, `reservations`, `pickups`, `pickup_events`, `notifications`, `impact_records`, `audit_logs` (`packages/database/src/schema/` & `relations/index.ts`).
- **PostGIS Spatial Types & Queries:** Custom `geographyPoint` (`geography(Point, 4326)`) + GiST spatial indexes + 4 parameterized SQL queries in `packages/database/src/geo/index.ts` (`findNgosWithinRadius`, `calculateDistance`, `findAvailableListingsNearLocation`, `findAvailableVolunteersNearLocation`).
- **Initial Migration Generated:** `packages/database/drizzle/0000_nasty_epoch.sql` (`CREATE EXTENSION IF NOT EXISTS postgis`, 7 enums, 12 tables, 14 FKs, 4 GiST + 18 B-tree indexes).
- **Seed Script & Docker Compose:** `packages/database/src/seeds/seed.ts` (Jaipur demonstration dataset) and `infrastructure/docker-compose.yml` (`postgis/postgis:16-3.4` and `redis:7-alpine`).

---

## 3. Incomplete Features

1. **End-to-End Persistence (Frontend <-> Backend <-> PostgreSQL):**
   - Zero frontend pages consume `apps/web/src/lib/api-services.ts`; all 23 pages rely on `apps/web/src/lib/demo-data.ts`, inline arrays, and `setTimeout` simulations.
   - 11 of 12 domain services in `apps/api/src/` return hardcoded/in-memory arrays instead of querying PostgreSQL via `DatabaseService`.
2. **Authentication & Role-Based Access Control (RBAC):**
   - `LoginPage` (`/login`) and `RegisterPage` (`/register`) use `setTimeout` and redirect without calling `/api/v1/auth/*`.
   - `AuthService` returns mock users and `'sample_jwt_token_foundation_stage'`. No real JWT signing, verification, password comparison, or session management exists.
3. **Zomato/Swiggy-Style Map Discovery & Volunteer Routing:**
   - `/ngo/discover` displays a static CSS-dot radar mockup with hardcoded Bengaluru pins (`Oberoi Kitchens`, `Artisan Bakery`) instead of Google Maps.
   - `/volunteer/tasks` has a `"GPS Route"` button with no handler and no map/directions integration.
   - No live order/pickup tracking screen with route polyline, moving volunteer marker, or live ETA.
4. **Live Expiry Timers & Automatic Expiration:**
   - UI shows static strings (`"< 3 hrs left"`, `"Today, 18:30 IST"`).
   - No BullMQ/Redis delayed jobs exist to send urgent expiry alerts or transition expired listings to `EXPIRED`.
5. **Real-Time Socket.IO Event Flow:**
   - `EventsGateway` only logs `handleConnection`/`handleDisconnect` and returns a stub `{ status: 'ACTIVE' }` for `subscribeToListingUpdates`. No server-side broadcasts or frontend `socket.io-client` listeners exist.
6. **Impact Visualizations (Recharts) & Image Storage (Cloudinary):**
   - `recharts` is installed in `apps/web/package.json` but unused across all pages (`/impact`, `/donor/dashboard`, `/ngo/dashboard`, `/volunteer/dashboard`, `/admin/dashboard`).
   - Cloudinary is not configured; listing image upload does not exist.

---

## 4. Critical Bugs & Security Problems

### Security Problems
1. **Unprotected API Endpoints (No Auth/RBAC Guards):** Zero `@UseGuards(...)` or role checks exist across all controllers (`AdminController`, `UsersController`, `FoodListingsController`, `ReservationsController`, `PickupsController`, `DonorsController`, `NgosController`, `VolunteersController`, `NotificationsController`). Any anonymous caller can approve/reject verifications via `POST /api/v1/admin/verifications/:id` or list all users via `GET /api/v1/users`.
2. **Hardcoded Impersonated Actor IDs:** Controllers pass fake static IDs (`'donor-1'` in `FoodListingsController.create`, `'ngo-1'` in `ReservationsController.create`, `'usr_temp_context'` in `DonorsController.create` & `NgosController.create`) instead of reading an authenticated `req.user`.
3. **Raw OTP Exposure & Bypassed Verification:**
   - `ReservationsService` (`apps/api/src/reservations/reservations.service.ts`) stores and returns plaintext `pickupOtp` and `deliveryOtp` in `GET /api/v1/reservations`.
   - `PickupsService.verifyPickup()` (`apps/api/src/pickups/pickups.service.ts`) ignores `dto.otp` completely and unconditionally sets `verificationOtpUsed = true`.
4. **Unsalted SHA-256 Passwords in Seed:** `packages/database/src/seeds/seed.ts` hashes passwords with raw `SHA-256` (`createHash('sha256')`) instead of `bcrypt`/`argon2`.
5. **Hardcoded Fallback Secrets & Credentials:** `apps/api/src/config/configuration.ts` falls back to `'foodloop_dev_secret_key_change_in_production'` and default DB credentials (`foodloop_user:foodloop_password`) if env vars are unset.
6. **Permissive WebSocket CORS & Unauthenticated Socket:** `apps/api/src/notifications/events.gateway.ts` sets `cors: { origin: '*' }` with no JWT handshake validation.
7. **Internal Error Leakage:** `apps/api/src/common/filters/http-exception.filter.ts` (lines 35-44) exposes raw `exception.message` for unhandled `Error` instances (e.g., PostgreSQL/Drizzle SQL errors) directly in the JSON response.
8. **Permissive Input Validation & Public Role Switcher:**
   - `apps/api/src/main.ts` sets `forbidNonWhitelisted: false` in `ValidationPipe`.
   - `DashboardShell.tsx` exposes a one-click `Switch: Donor | NGO | Volunteer | Admin` bar with no authentication check.

### Critical Functional & Code Bugs
1. **PostGIS EWKB `fromDriver` Deserialization Bug (`packages/database/src/schema/common.ts`):** `geographyPoint.fromDriver` expects WKT (`POINT(lng lat)`), but `node-postgres` (`pg`) returns PostgreSQL `geography(Point, 4326)` values as **hex-encoded EWKB** (`0101000020E6100000...`). Selecting any row via Drizzle ORM (`db.select().from(donors)` / `ngos` / `volunteers` / `foodListings`) will silently parse coordinates as `{ longitude: 0, latitude: 0 }` unless EWKB hex parsing or `ST_AsText(...)` is used.
2. **Eager Pool Initialization Before Config Load (`packages/database/src/client.ts` vs `database.service.ts`):** `client.ts` executes `export const db = createDbClient()` at import time using `process.env.DATABASE_URL` or the hardcoded fallback, *before* NestJS `ConfigService` runs `DatabaseService.onModuleInit()`. Consequently, `getDatabasePool(dbUrl)` inside `onModuleInit()` returns the already-initialized pool and ignores `dbUrl` if it came from Nest `ConfigModule`.
3. **React `useApi` Infinite Loop Risk (`apps/web/src/hooks/use-api.ts`):** `execute` lists `[apiFn, onSuccess, onError]` in `useCallback`, and `useEffect` triggers `execute()` whenever `immediate: true`. Passing inline functions will cause continuous re-fetching.
4. **Shared-Types vs. Database Schema Contract Mismatches:**
   - `ListingStatus` in `packages/shared-types` uses `DRAFT` and `IN_TRANSIT`, whereas `food_listing_status` enum in PostgreSQL uses `PICKUP_ASSIGNED` and `PICKED_UP` (and lacks `DRAFT`).
   - `FoodListing` in `shared-types` expects `dietaryTags`, `storageRequirement`, `temperatureCelsius`, `pickupWindowStart`, `pickupWindowEnd`, and `co2OffsetKgEstimated`, while `food_listings` table does not have those columns.
5. **DTO Gaps (`apps/api/src/food-listings/dto/create-listing.dto.ts`):** Missing `pickupLocation` (coordinates/address) and `images` fields; date strings only use `@IsString()` instead of `@IsISO8601()`, with no check that `expiresAt > pickupWindowStart`.
6. **Health Endpoint Reports `'ok'` When DB Is Offline (`apps/api/src/app.service.ts`):** `/api/v1/health` returns top-level `status: 'ok'` and HTTP `200` even when `dbHealth.healthy === false`.
7. **City Data Split (Bengaluru vs. Jaipur):** Frontend mock data and backend mock services hardcode **Bengaluru**, while `packages/database/src/seeds/seed.ts` seeds **Jaipur**.
8. **Next.js Image Host Config (`apps/web/next.config.mjs`):** `images.remotePatterns` only whitelists `images.unsplash.com`; Cloudinary (`res.cloudinary.com`) is not permitted yet.
9. **Non-Idempotent Seed Script:** `packages/database/src/seeds/seed.ts` will fail with duplicate email errors if executed twice and lacks a `NODE_ENV === 'production'` safeguard.

---

## 5. Missing Database Functionality

### Execution & Environment Blockers
- **PostgreSQL + PostGIS Offline:** Neither Docker nor a local PostgreSQL service is running on port `5432`, so `0000_nasty_epoch.sql` has **not been applied** and `seed.ts` has **not been run** against a live database.

### Schema & Constraint Gaps (Required for Full Zomato/Swiggy Flow)
1. **`food_listings` table additions:**
   - `remaining_quantity` (double precision) to support partial batch claims and atomic decrement.
   - `dietary_tags` (`jsonb`), `storage_requirement` (enum: `HOT_HOLDING`, `REFRIGERATED`, `FROZEN`, `ROOM_TEMPERATURE`), `initial_temperature_celsius` (`double precision`), `pickup_window_end` (`timestamptz`), `is_urgent` (`boolean`), and `expiry_notified_at` (`timestamptz`).
2. **`pickups` table additions:**
   - `route_polyline` (`text`), `estimated_distance_km` (`double precision`), `estimated_duration_min` (`integer`), `eta_at` (`timestamptz`), `current_lat` / `current_lng` (`double precision`), and `rejection_reason` (`text`).
3. **`donors`, `ngos`, `volunteers` additions:**
   - `donors`: `fssai_license_number`, `verification_document_urls` (`jsonb`), `average_rating`, `total_rescues`.
   - `ngos`: `daily_meal_capacity`, `darpan_id`, `verification_document_urls` (`jsonb`).
   - `volunteers`: `average_rating`, `completed_deliveries_count`, `last_location_updated_at`.
4. **New `ratings_reviews` table (recommended):** Post-delivery food quality and courier timeliness ratings.
5. **Database `CHECK` Constraints:** Enforce `quantity > 0`, `remaining_quantity >= 0`, `reserved_quantity > 0`, `expiry_at > available_from`, and `service_radius_km > 0` in SQL migrations.
6. **Spatial Query Enhancements (`packages/database/src/geo/index.ts`):** Add parameterized queries for paginated listing discovery with dietary/category filters, nearest-volunteer ranking, and donor-pickup-NGO corridor distance.

---

## 6. Missing API Functionality

1. **Auth & Security Layer:**
   - Real registration (`bcrypt` password hashing + automatic creation of `users` + role profile or onboarding flow).
   - Real login (`bcrypt.compare` + `JwtService.signAsync` returning access & refresh tokens).
   - `JwtAuthGuard`, `RolesGuard`, `@CurrentUser()` decorator, and `POST /api/v1/auth/logout` / `refresh`.
2. **Real Drizzle Persistence Across All 11 Domain Modules:**
   - `users/`, `donors/`, `ngos/`, `volunteers/` (onboarding profiles, live GPS coordinate update `PATCH /volunteers/me/location`, availability toggle).
   - `food-listings/` (create with PostGIS `POINT`, photo URLs, update/cancel, geospatial discover query with filters & remaining quantity).
   - `reservations/` (transactional `SELECT ... FOR UPDATE` lock to prevent double-booking, partial quantity support, cancellation restoring `remaining_quantity`, hashed 6-digit OTP generation).
   - `pickups/` (volunteer task acceptance, pickup OTP + temperature verification, delivery OTP verification, `pickup_events` timeline logging, auto-creation of `impact_records` upon `COMPLETED`).
   - `matching/` (real PostGIS + scoring algorithm factoring distance, NGO capacity, dietary fit, and urgency).
   - `impact/` (real SQL `SUM` / `COUNT` / time-series aggregations from `impact_records` filtered by user/city/date range).
   - `notifications/` (DB persistence + real-time push over Socket.IO).
   - `admin/` (real `verification_status` updates, user suspension, `audit_logs` insertion, system telemetry queries).
3. **Google Maps Platform Server Integration:**
   - Geocoding service (address -> lat/lng) and Directions / Distance Matrix service (road distance, route polyline, real ETA for volunteer routing).
4. **Redis + BullMQ Workers:**
   - Delayed job queued on listing creation: `T-60 min` urgent expiry alert + at `expiry_at` automatic status transition `AVAILABLE` -> `EXPIRED` and unconfirmed reservation cleanup.
   - Notification dispatch queue.
5. **Cloudinary Media Upload API:**
   - Signed upload URL generation or multipart upload endpoint (`POST /api/v1/uploads/image`) for food photos and verification certificates.
6. **Real-Time Socket.IO Events (`EventsGateway`):**
   - Authenticated socket rooms (`city:*`, `ngo:*`, `donor:*`, `volunteer:*`, `pickup:*`) emitting `listing:created`, `listing:expiring`, `reservation:updated`, `pickup:status_changed`, and `volunteer:location_updated`.
7. **Automated Backend Tests:** Unit and Supertest e2e tests covering auth, reservation concurrency locking, OTP verification, and PostGIS queries.

---

## 7. Missing Frontend Functionality

1. **Global Auth State & Route Protection:**
   - `AuthContext` + token refresh/logout handling, protecting `/donor/*`, `/ngo/*`, `/volunteer/*`, and `/admin/*` routes, and replacing the public open Role Switcher with authenticated user session controls.
2. **Real API Wiring Across All 23 Pages:**
   - Replace `SAMPLE_LISTINGS`, `PLATFORM_METRICS`, and `DEMO_RECENT_RESCUES` imports across dashboards and list views with live `apiServices` calls, loading skeletons, and error/empty states.
3. **Google Maps Interactive Components:**
   - **NGO Discovery Map (`/ngo/discover`):** Interactive Google Map with NGO home marker, dynamic radius circle (`3km`–`25km`), clustered donor food pins, and click-to-claim cards.
   - **Donor Location Picker (`/donor/create-listing`):** Google Places Autocomplete + draggable pin drop for exact pickup coordinates.
   - **Live Zomato/Swiggy Tracking View (new `/track/[pickupId]` or embedded drawer in `/ngo/reservations` & `/donor/listings`):** Route polyline (Donor -> NGO), live animated Volunteer courier marker updated via Socket.IO, live ETA, and 5-step progress stepper.
   - **Volunteer Route Console (`/volunteer/tasks`):** Interactive route preview (Current GPS -> Donor -> NGO) + `"Open in Google Maps"` / embedded turn-by-turn leg switcher + live GPS broadcaster (`navigator.geolocation.watchPosition`).
4. **Live Countdown Expiry Timers & Swiggy-Like Filters:**
   - Shared `<ExpiryCountdown expiresAt={...} />` component ticking live (`HH:MM:SS`) with urgency color states and auto-expiry UI handling.
   - Veg/Dietary filter chips, portion filter, search input, and sort (`Nearest`, `Expiring Soon`, `Largest Batch`).
5. **Interactive Workflows & Modals:**
   - **NGO Listing Detail Drawer/Page (`/ngo/discover/[id]`):** Food photos, allergens, temperature, donor rating, partial-portion selector, confirm reservation.
   - **Donor Photo Upload & Batch Management (`/donor/create-listing`, `/donor/listings`):** Cloudinary image uploader, edit/cancel listing, and real per-reservation Pickup OTP card.
   - **Volunteer Pickup & Delivery Verification Modal (`/volunteer/tasks`):** Input 6-digit OTP + measured temperature at donor pickup and 6-digit Delivery OTP at NGO drop-off.
   - **Admin Rejection/Audit Modal & User Actions (`/admin/verifications`, `/admin/users`, `/admin/listings`):** Reject with reason, inspect uploaded documents, activate/suspend accounts, force-cancel unsafe listings.
6. **Real Charts (`Recharts`) & Real-Time Notification Center:**
   - Render Recharts area/bar/donut charts on `/impact` and the 4 role dashboards (`Meals Saved Over Time`, `CO2 Avoided by Category`, `Rescue Fulfillment Rate`).
   - Wire the `Bell` button in `DashboardShell.tsx` to a live notification popover fed by `notificationsApi` + Socket.IO toast alerts.
7. **Missing Profile & Onboarding Pages:**
   - `/donor/profile`, `/ngo/profile`, `/volunteer/profile` for editing service radius, dietary requirements, vehicle/thermal gear status, and uploading FSSAI/80G verification documents.

---

## 8. Required Dependencies (Missing from `package.json`)

### Backend (`apps/api/package.json`)
| Package | Purpose |
|---|---|
| `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`, `@types/passport-jwt` | JWT authentication and route guards |
| `bcrypt`, `@types/bcrypt` (or `argon2`) | Secure salted password & OTP hashing |
| `@nestjs/bullmq`, `bullmq`, `ioredis` | Redis-backed delayed expiry timers & notification queues |
| `@googlemaps/google-maps-services-js` | Server-side Geocoding, Distance Matrix & Directions polylines |
| `cloudinary`, `multer`, `@types/multer` | Food image & license document upload |
| `@nestjs/throttler` | API rate limiting (auth & OTP endpoints) |
| `jest`, `@nestjs/testing`, `supertest`, `@types/supertest` | Automated unit & integration testing |

### Frontend (`apps/web/package.json`)
| Package | Purpose |
|---|---|
| `@vis.gl/react-google-maps` (or `@react-google-maps/api`) | Interactive Google Maps, markers, radius circles, Places & polylines |
| `socket.io-client` | Real-time listing updates, alerts, and live volunteer GPS tracking |
| `react-hook-form`, `@hookform/resolvers` | Form state wired directly to `@foodloop/validation` Zod schemas |
| `sonner` (or toast primitive) | Real-time Zomato/Swiggy-style alert toasts |

### Infrastructure / External API Keys Required
- Running **PostgreSQL 16 + PostGIS 3.4** (`DATABASE_URL`) and **Redis 7** (`REDIS_HOST`, `REDIS_PORT`).
- `GOOGLE_MAPS_API_KEY` (backend) + `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (frontend, HTTP-referrer restricted).
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- Strong `JWT_SECRET` & `JWT_REFRESH_SECRET`.

---

## 9. Implementation Priorities (Recommended Execution Order)

### Priority 1 — Database Activation, Contract Alignment & Bug Fixes (Foundation)
1. Start PostgreSQL + PostGIS and Redis (via `infrastructure/docker-compose.yml` or cloud PostGIS such as Neon/Supabase) and apply `0000_nasty_epoch.sql` + `seed.ts`.
2. Fix `geographyPoint.fromDriver` in `packages/database/src/schema/common.ts` to decode PostGIS EWKB hex (or standardize WKT selection) and fix eager pool creation in `packages/database/src/client.ts`.
3. Align `@foodloop/shared-types`, `@foodloop/validation`, and Drizzle schemas (`food_listings` missing columns, enum sync, `remaining_quantity`, `pickups` route/ETA fields, SQL `CHECK` constraints) and generate migration `0001_*`.
4. Fix `apps/web/src/hooks/use-api.ts` dependency stability and `apps/api/src/common/filters/http-exception.filter.ts` error sanitization.

### Priority 2 — Authentication, RBAC & Profile Onboarding (Security)
1. Implement `bcrypt` hashing, JWT login/register/me, `JwtAuthGuard`, `RolesGuard`, and remove all hardcoded actor IDs from controllers.
2. Wire `/login` and `/register` to real API endpoints, add `AuthContext` + route protection, and replace the unauthenticated Role Switcher in `DashboardShell.tsx`.
3. Add `/donor/profile`, `/ngo/profile`, and `/volunteer/profile` setup + admin verification document workflow (`/admin/verifications`).

### Priority 3 — Core Food Loop (Donors -> Geofenced Matching -> NGOs)
1. Implement Drizzle-backed `FoodListingsService` (with PostGIS point storage + Cloudinary photo upload) and wire `/donor/create-listing`, `/donor/listings`, `/donor/history`.
2. Implement PostGIS + dietary/capacity `MatchingService` and transactional `ReservationsService` (`SELECT ... FOR UPDATE`, partial quantity decrement, hashed OTP generation).
3. Wire `/ngo/discover` with live expiry countdown timers (`<ExpiryCountdown />`), filters, and real claim flow.

### Priority 4 — Zomato/Swiggy Live Tracking, Google Maps & Volunteer Routing
1. Integrate Google Maps API on backend (Directions/Distance Matrix/Geocoding) and frontend (`@vis.gl/react-google-maps`) across `/donor/create-listing`, `/ngo/discover`, `/volunteer/tasks`, and live tracking view (`/track/[pickupId]` / `/ngo/reservations`).
2. Implement `PickupsService` (volunteer task assignment, real 6-digit Pickup & Delivery OTP verification + temperature checks, `pickup_events` timeline, automatic `impact_records` creation).
3. Upgrade `EventsGateway` + add `socket.io-client` for live courier GPS streaming (`volunteer:location_updated`), live status steppers, and notification bell updates.

### Priority 5 — Automation, Analytics & Verification
1. Configure Redis + BullMQ workers for automated `T-60m` urgent expiry alerts and automatic `EXPIRED` status transitions.
2. Wire `ImpactService` to real `impact_records` SQL aggregations and build `Recharts` impact visualizations on `/impact` and all 4 role dashboards.
3. Add Jest + Supertest integration tests (concurrency lock, OTP validation, expiry job, PostGIS queries) and verify full production build (`npm run typecheck`, `npm run build`, `npm test`).
