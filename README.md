# FOODLOOP — Zero-Waste Food Sharing & Redistribution Platform

FOODLOOP is a full-stack environmental technology monorepo connecting commercial food donors (hotels, restaurants, hostels, campus mess halls, caterers, and event organizers) with verified NGOs and volunteer couriers to rescue surplus edible food in real time.

---

## Key Capabilities

- **Geospatial Food Discovery (`PostGIS`):** Verified NGOs search and filter live surplus food batches within configurable radii (`3 km` – `25 km`), view `HH:MM:SS` expiry countdowns, inspect dietary/allergen tags, and reserve full or partial quantities inside row-locked PostgreSQL transactions (`SELECT ... FOR UPDATE`).
- **Google Maps & Spatial Fallback:** Supports Google Maps JavaScript API + Places Autocomplete (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`) and server-side Google Routes API (`GOOGLE_MAPS_SERVER_API_KEY`), with an automatic PostGIS Spatial Radar & geodesic fallback when API keys are omitted locally.
- **Live Volunteer Dispatch & Dual-OTP Safety:** Automatic PostGIS volunteer matching checks thermal transport capability, generates salted SHA-256 OTP hashes for donor handoff and shelter drop-off, enforces storage-temperature compliance (`>= 57°C` hot holding, `0–5°C` refrigerated, `<= -15°C` frozen, `5–35°C` ambient), and streams live courier GPS over authenticated Socket.IO `/events` rooms (`/track/[pickupId]`).
- **Background Jobs & Notifications (`BullMQ` + `Redis` + `Socket.IO`):** Schedules automated nearby-NGO alerts, urgency flagging, 45-minute expiry warnings, automatic expiration at `expiry_at`, pickup reminders, and real-time toast + notification bell feeds.
- **Audited Impact Accounting (`Recharts` + `PostgreSQL`):** Computes meals saved, food weight (`kg`), $\text{CO}_2\text{e}$ emissions avoided (`IPCC_FOOD_WASTE_V2`), and water preserved strictly on verified delivery completion (`PickupsService.verifyDelivery`), powering `/impact` and role dashboards.

---

## Monorepo Architecture

```text
foodloop-monorepo/
├── apps/
│   ├── api/                 # NestJS 10 REST API, Socket.IO gateway, BullMQ workers
│   └── web/                 # Next.js 14 App Router (Tailwind CSS, shadcn/ui, Recharts)
├── packages/
│   ├── database/            # Drizzle ORM schemas (15 tables), migrations, PostGIS helpers, seed
│   ├── shared-types/        # Shared TypeScript interfaces & role/status enums
│   └── validation/          # Shared Zod validation schemas
├── infrastructure/          # Docker Compose (PostGIS 16-3.4 + Redis 7 + prod multi-service)
├── docs/                    # Architecture & environmental methodology specs
├── README.md
├── INSTALLATION_GUIDE.md
├── DATABASE_DOCUMENTATION.md
├── API_DOCUMENTATION.md
├── DEPLOYMENT_GUIDE.md
└── PROJECT_REPORT.md
```

---

## Documentation Index

- [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md) — Local setup, Docker dependencies, migrations, seeding, and test execution.
- [DATABASE_DOCUMENTATION.md](DATABASE_DOCUMENTATION.md) — PostgreSQL 16 + PostGIS 3.4 schema reference, indexes, spatial queries, and locking model.
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — REST endpoints (`/api/v1`), Swagger docs, WebSocket `/events` protocol, and error handling.
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) — Production deployment across Vercel, Render, managed PostGIS/Redis, Cloudinary, and Google Maps.
- [PROJECT_REPORT.md](PROJECT_REPORT.md) — Phase 1–10 completion report, verified test results, security/performance audit, and known limitations.
