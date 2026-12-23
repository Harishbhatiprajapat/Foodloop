# FOODLOOP API & Real-Time WebSocket Documentation

- **Base URL:** `http://localhost:4000/api/v1`
- **Interactive Swagger UI:** `http://localhost:4000/api/v1/docs` (OpenAPI JSON at `/api/v1/docs-json`)
- **Response Envelope:** Every HTTP response is normalized via `TransformInterceptor` (`{ success, statusCode, data, timestamp }`). Error responses are normalized via `AllExceptionsFilter`.
- **Rate Limiting:** `@nestjs/throttler` (`300` req/min global default; stricter limits on `/auth/register`, `/auth/login`, and `/auth/forgot-password`).

---

## 1. REST Endpoints by Module

### System Health
- `GET /health` *(Public)* — Reports API uptime, environment, PostgreSQL version, PostGIS availability, and query latency (`503` / unhealthy status if DB unreachable).

### Authentication (`/auth`)
- `POST /auth/register` *(Public)* — Register `DONOR`, `NGO`, or `VOLUNTEER`; returns access + refresh tokens; notifies active Admins on Donor/NGO signup.
- `POST /auth/login` *(Public)* — Verify password (`bcrypt`), issue JWT access token & rotated refresh token.
- `POST /auth/refresh` *(Public)* — Rotate refresh token with reuse-detection revocation.
- `POST /auth/logout` *(Bearer)* — Revoke refresh session(s).
- `POST /auth/forgot-password` / `POST /auth/reset-password` *(Public)* — Issue and consume hashed reset token.
- `GET /auth/me` *(Bearer)* — Current user details + linked domain profile IDs & verification status.

### Users & Profiles (`/users`, `/donors`, `/ngos`, `/volunteers`)
- `GET /users` *(ADMIN)*, `GET /users/:id` *(Owner/ADMIN)*, `PATCH /users/:id` *(Owner/ADMIN — name, phone, avatarUrl)*.
- `GET /donors`, `GET /donors/:id`, `POST /donors` *(DONOR/ADMIN)*, `PATCH /donors/:id` *(DONOR/ADMIN — business info, FSSAI, verification documents, resubmission)*.
- `GET /ngos`, `GET /ngos/:id`, `POST /ngos` *(NGO/ADMIN)*, `PATCH /ngos/:id` *(NGO/ADMIN — registration, Darpan ID, service radius, food requirements, verification documents)*.
- `GET /volunteers` *(privacy-masked GPS/phone for non-ADMIN/non-owner)*, `GET /volunteers/:id`, `POST /volunteers`, `PATCH /volunteers/:id` *(vehicle, thermal, availability, address, service area, radius)*, `PATCH /volunteers/:id/status`.

### Food Listings & Matching (`/food-listings`, `/matching`)
- `GET /food-listings` *(Public — category, dietaryTag, search, city, minQuantity, expiringSoonHours, PostGIS `latitude`/`longitude`/`radiusKm`, sortBy)*.
- `GET /food-listings/:id` *(Public)*.
- `POST /food-listings` *(Verified DONOR/ADMIN)* — Emits `listing:created` and schedules BullMQ lifecycle jobs.
- `PATCH /food-listings/:id` *(Owner DONOR/ADMIN)*, `DELETE /food-listings/:id` *(Owner DONOR/ADMIN)*.
- `POST /matching/nearby-ngos`, `POST /matching/best-volunteer`, `POST /matching/routes` *(Google Routes API with PostGIS geodesic fallback)*.

### Reservations & Pickups (`/reservations`, `/pickups`)
- `POST /reservations` *(Verified NGO/ADMIN)* — Row-locked partial/full claim; optional automatic volunteer PostGIS matching & pickup creation.
- `GET /reservations`, `GET /reservations/:id`, `PATCH /reservations/:id/cancel`.
- `GET /pickups`, `GET /pickups/:id` *(includes 8-step `workflowStage`, sanitized without OTP hashes)*, `POST /pickups`.
- `PATCH /pickups/:id/assign-volunteer`, `PATCH /pickups/:id/status`.
- `POST /pickups/:id/events` *(checkpoints `REACHED_DONOR`, `IN_TRANSIT`, `REACHED_NGO`)*, `POST /pickups/:id/temperature`.
- `POST /pickups/:id/verify-pickup` *(validates storage thermal compliance BEFORE handoff + 6-digit pickup OTP)*.
- `POST /pickups/:id/verify-delivery` *(validates delivery OTP, marks `COMPLETED`, generates `impact_records`, increments rescue counters)*.

### Notifications & Media Uploads (`/notifications`, `/uploads`)
- `GET /notifications/user/:userId`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`, `POST /notifications` *(ADMIN)*.
- `POST /uploads/file` *(Bearer)* — Multipart file upload (max 5 MB, JPEG/PNG/WEBP/PDF MIME + magic-byte signature validation + Cloudinary upload).
- `GET /uploads/cloudinary-signature` *(Bearer)*.

### Impact & Admin (`/impact`, `/admin`)
- `GET /impact/metrics` *(Public)*, `GET /impact/analytics` *(Public — 6 Recharts series + methodology)*, `GET /impact/ledger` *(Public)*.
- `GET /impact/role/donor`, `GET /impact/role/ngo`, `GET /impact/role/volunteer`, `GET /impact/role/admin`.
- `GET /admin/users`, `PATCH /admin/users/:id/suspend`, `GET /admin/verifications?status=PENDING|VERIFIED|REJECTED|ALL`, `POST /admin/verifications/:id`, `PATCH /admin/donors/:id/verify`, `PATCH /admin/ngos/:id/verify`, `GET /admin/listings`, `PATCH /admin/listings/:id/status`, `GET /admin/audit-logs`, `GET /admin/telemetry` *(All `ADMIN` only)*.

---

## 2. Socket.IO Real-Time Protocol (`/events` namespace)

- **Authentication:** Connect with `{ auth: { token: "<JWT>" } }` or `Authorization: Bearer <JWT>`. Unauthenticated sockets are disconnected immediately.
- **Automatic Rooms:** `user:<userId>` and `role:<role>`.
- **Client Events:**
  - `subscribeToListingUpdates({ city? })` -> joins `listings:<city>`
  - `subscribeToPickup({ pickupId })` -> validates Donor/NGO/Volunteer/ADMIN authorization against PostgreSQL before joining `pickup:<pickupId>`
  - `volunteer:location_update({ pickupId?, latitude, longitude })` -> validates VOLUNTEER/ADMIN ownership, updates PostGIS & `pickups` coordinates, broadcasts `volunteer:location_updated`.
- **Server Broadcasts:** `listing:created`, `listing:updated`, `listing:reserved`, `listing:expired`, `pickup:assigned`, `pickup:status_changed`, `volunteer:location_updated`, `notification:new`.
