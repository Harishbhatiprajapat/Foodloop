# Google Maps Platform Integration Guide for FOODLOOP

FOODLOOP integrates **Google Maps Platform** across discovery, address geocoding, road routing, and real-time courier tracking, while automatically falling back to **PostGIS geodesic & spatial radar** mode whenever API keys are absent or unavailable.

---

## 1. Required Google Cloud APIs

Inside your Google Cloud Console project (with billing enabled), enable the following APIs:

1. **Maps JavaScript API**
   - Powers interactive street maps, custom markers (donors, NGOs, food listings, live volunteer couriers), radius circles, zoom/center controls, and route polylines in:
     - `FoodDiscoveryMap` (`/ngo/discover`)
     - `ListingDetailMap` (`/ngo/discover/[id]`)
     - `LiveTrackingMap` (`/track/[pickupId]`)
2. **Places API** *(or Places API (New) with Autocomplete enabled)*
   - Powers **Google Places Autocomplete** inside `LocationSearchInput` for:
     - Donor pickup addresses (`/donor/create-listing`)
     - Donor organization profile addresses (`/donor/profile`)
     - NGO shelter addresses (`/ngo/profile` & `/ngo/discover`)
     - Volunteer courier base addresses (`/volunteer/profile`)
3. **Routes API** (`directions/v2:computeRoutes`)
   - Powers server-side road routing inside `RoutesService` (`POST /api/v1/matching/routes`), returning actual road distance (`km`), traffic-aware ETA, and encoded road polylines.

*(Optional)* **Geocoding API** is not required for standard Places Autocomplete selections because `PlaceResult.geometry.location` already supplies exact WGS-84 coordinates (`lat`, `lng`) stored in PostgreSQL PostGIS `geography(Point, 4326)`.

---

## 2. API Keys & Environment Variables (Security Split)

FOODLOOP strictly separates the **public browser key** from the **private server key**.

### A. Browser Key (`apps/web/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=AIzaSy_YOUR_HTTP_REFERRER_RESTRICTED_KEY
```

**Recommended Google Cloud Restrictions for Browser Key:**
- **Application restriction:** **Websites (HTTP referrers)**
  - Local dev: `http://localhost:3000/*`, `http://127.0.0.1:3000/*`
  - Production: `https://your-foodloop-domain.com/*`
- **API restriction:** Restrict key to **Maps JavaScript API** and **Places API** only.

### B. Server Key (`apps/api/.env`)

```env
GOOGLE_MAPS_SERVER_API_KEY=AIzaSy_YOUR_IP_RESTRICTED_SERVER_KEY
```

> **Security Rule:** NEVER place `GOOGLE_MAPS_SERVER_API_KEY` inside `apps/web/` or prefix it with `NEXT_PUBLIC_`. All Google Routes API calls are proxied through NestJS `RoutesService` (`apps/api/src/matching/routes.service.ts`).

**Recommended Google Cloud Restrictions for Server Key:**
- **Application restriction:** **IP addresses** (your backend server / Render / AWS egress IP; omit or scope for local dev).
- **API restriction:** Restrict key to **Routes API** only.

---

## 3. Graceful Fallback Behavior (No Keys Configured)

If `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` or `GOOGLE_MAPS_SERVER_API_KEY` is empty, starts with `your_`, or fails to load:
- **Maps (`FoodDiscoveryMap`, `ListingDetailMap`, `LiveTrackingMap`)**: Automatically render FOODLOOP's interactive **PostGIS Spatial Radar** with coordinate projection, click-to-pin selection, zoom controls, live courier markers, and route lines.
- **Address Search (`LocationSearchInput`)**: Supports browser HTML5 Geolocation (`My Location`), direct `lat, lng` coordinates, and curated Jaipur hub presets, saving coordinates directly into PostgreSQL PostGIS.
- **Routing (`RoutesService`)**: Automatically switches to `POSTGIS_GEODESIC_FALLBACK` using PostGIS `ST_Distance` (`× 1.28` urban road factor) and courier vehicle speed profiles.
