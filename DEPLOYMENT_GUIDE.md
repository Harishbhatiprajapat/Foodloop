# FOODLOOP Production Deployment Guide

## 1. Recommended Target Topology

| Component | Recommended Host | Artifact / Config |
|---|---|---|
| Frontend (`apps/web`) | **Vercel** (Next.js 14) or Docker | [apps/web/vercel.json](apps/web/vercel.json) / [apps/web/Dockerfile](apps/web/Dockerfile) |
| Backend API & Workers (`apps/api`) | **Render** / Railway / ECS (Node 20) | [render.yaml](render.yaml) / [apps/api/Dockerfile](apps/api/Dockerfile) |
| PostgreSQL + PostGIS | **Neon / Supabase / AWS RDS** (`postgis` extension enabled) | [packages/database](packages/database) |
| Redis (BullMQ) | **Upstash Redis / Render Key Value / Redis Cloud** | `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` |
| Media Storage | **Cloudinary** | `CLOUDINARY_*` server env vars |
| Maps & Routing | **Google Maps Platform** | Browser & Server API keys |
| Full Container Stack | Self-hosted Docker Compose | [infrastructure/docker-compose.prod.yml](infrastructure/docker-compose.prod.yml) |

---

## 2. Database (PostgreSQL + PostGIS)

1. Provision PostgreSQL 16+ and enable PostGIS:
   ```sql
   CREATE EXTENSION IF NOT EXISTS postgis;
   ```
2. Run Drizzle migrations against production `DATABASE_URL` (never run development `db:seed` in production):
   ```bash
   npm run db:migrate --workspace=@foodloop/database
   ```

---

## 3. Redis (BullMQ Queues)

- Ensure Redis eviction policy is set to **`noeviction`** (recommended by BullMQ so delayed expiry and reminder jobs are never evicted under memory pressure).
- Enable AOF persistence (`--appendonly yes`, configured in `infrastructure/docker-compose.prod.yml`).

---

## 4. Backend (`apps/api` on Render / Docker)

Set required production secrets:

```env
NODE_ENV=production
PORT=4000
API_PREFIX=api/v1
DATABASE_URL=postgresql://...
REDIS_HOST=...
REDIS_PORT=6379
REDIS_PASSWORD=...
JWT_SECRET=<64-char-random-secret>
JWT_REFRESH_SECRET=<64-char-random-secret>
CORS_ORIGIN=https://your-foodloop-domain.vercel.app
GOOGLE_MAPS_SERVER_API_KEY=<server-ip-restricted-routes-key>
CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>
CLOUDINARY_FOLDER=foodloop-prod
```

*Note: `apps/api/src/config/configuration.ts` enforces fail-fast startup rejection in `NODE_ENV=production` if `JWT_SECRET` or `JWT_REFRESH_SECRET` remains at development defaults.*

---

## 5. Frontend (`apps/web` on Vercel)

1. Configure Root Directory or Monorepo install/build commands per `apps/web/vercel.json`.
2. Set browser environment variables in Vercel Project Settings:
   - `NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1`
   - `NEXT_PUBLIC_SOCKET_URL=https://api.yourdomain.com`
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=<http-referrer-restricted-key>`

---

## 6. Google Maps & Cloudinary Security Restrictions

- **Google Browser Key (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`):** Restrict by **HTTP Referrer** (`https://your-domain.vercel.app/*`) and enable only *Maps JavaScript API* and *Places API*.
- **Google Server Key (`GOOGLE_MAPS_SERVER_API_KEY`):** Restrict by **Server IP** (Render/AWS egress) and enable only *Routes API*. Never prefix with `NEXT_PUBLIC_`.
- **Cloudinary (`CLOUDINARY_API_SECRET`):** Keep strictly server-side inside `apps/api`. Use `GET /api/v1/uploads/cloudinary-signature` or `POST /api/v1/uploads/file`.

---

## 7. Full Container Self-Hosting Option

```bash
docker compose -f infrastructure/docker-compose.prod.yml --env-file .env up -d --build
docker exec foodloop_api_prod npm run db:migrate --workspace=@foodloop/database
```
