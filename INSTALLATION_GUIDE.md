# FOODLOOP Installation & Local Development Guide

## Prerequisites

- **Node.js:** v20.x LTS (`npm` v10+)
- **Docker & Docker Compose:** For PostgreSQL 16 (`postgis/postgis:16-3.4`) and Redis 7 (`redis:7-alpine`)
- **Google Chrome** (optional, for running Playwright browser E2E tests)

---

## 1. Clone & Install Workspace Dependencies

From the repository root:

```bash
npm install
```

Build shared packages first so TypeScript declarations are generated:

```bash
npm run build --workspace=@foodloop/database
```

---

## 2. Configure Environment Variables

Copy the example environment templates:

```bash
# Root / Infrastructure
cp .env.example .env

# Backend API
cp apps/api/.env.example apps/api/.env

# Frontend Web
cp apps/web/.env.example apps/web/.env.local
```

Key local defaults:
- `DATABASE_URL=postgresql://foodloop_user:foodloop_password@localhost:5432/foodloop_db`
- `REDIS_HOST=localhost`
- `REDIS_PORT=6379`
- `NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1`
- `NEXT_PUBLIC_SOCKET_URL=http://localhost:4000`

*(Optional keys for full external map tiles/routes and media storage: `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_SERVER_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.)*

---

## 3. Start PostgreSQL (PostGIS) & Redis

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

Verify containers are healthy:

```bash
docker ps
```

---

## 4. Run Drizzle Migrations & Seed Demonstration Data

Apply all schema migrations (`0000` through `0003`):

```bash
npm run db:migrate --workspace=@foodloop/database
```

Seed realistic Jaipur demonstration records (5 donors, 5 NGOs, 8 volunteers, 15 listings, 5 completed reservations, 3 completed pickups, impact records, and an Admin account):

```bash
npm run db:seed --workspace=@foodloop/database
```

Demo seed credentials (`Password: FoodLoop2026!Demo`):
- **Admin:** `admin.jaipur.demo@foodloop.org`
- **Donor:** `rambagh.banquets.demo@foodloop.org`
- **NGO:** `robinhood.jaipur.demo@foodloop.org`
- **Volunteer:** `aditya.vol.demo@foodloop.org`

---

## 5. Run Backend & Frontend

In terminal 1 (NestJS API on port `4000`):

```bash
npm run dev:api
```

In terminal 2 (Next.js App on port `3000`):

```bash
npm run dev:web
```

- **Web App:** `http://localhost:3000`
- **API Base:** `http://localhost:4000/api/v1`
- **Health Check:** `http://localhost:4000/api/v1/health`
- **Swagger Docs:** `http://localhost:4000/api/v1/docs`

---

## 6. Build Verification & Tests

```bash
# TypeScript checks across workspaces
npm run typecheck --workspace=@foodloop/database
npm run typecheck --workspace=@foodloop/api
npm run typecheck --workspace=@foodloop/web

# Production builds
npm run build --workspace=@foodloop/api
npm run build --workspace=@foodloop/web

# Backend 21-test E2E suite (stop external API daemon first to avoid competing on Redis BullMQ queue)
npm run test:e2e --workspace=@foodloop/api

# Frontend Playwright Chrome E2E suite (with API and Web running on 4000 & 3000)
npm run test:e2e --workspace=@foodloop/web
```
