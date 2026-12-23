# FOODLOOP Platform Architecture

## System Overview
FOODLOOP is an environmental technology platform that facilitates closed-loop surplus food redistribution between commercial donors (restaurants, hotels, caterers, campus mess halls) and verified NGOs/shelters with volunteer logistics coordination.

```
                    +---------------------------+
                    |  Next.js 14 App (Web)     |
                    |  Editorial Forest/Cream   |
                    +-------------+-------------+
                                  |
                                  | REST / WS
                                  v
                    +---------------------------+
                    |      NestJS API (v1)      |
                    +-------+-----------+-------+
                            |           |
            +---------------+           +---------------+
            v                                           v
+-----------------------+                   +-----------------------+
|  PostgreSQL + PostGIS  |                   |     Redis + BullMQ    |
|  Geospatial queries   |                   |  Dispatch / Deadlines |
+-----------------------+                   +-----------------------+
```

## Workspaces
- `apps/web`: Next.js 14 App Router, Tailwind CSS, Lucide icons, Framer Motion, Recharts.
- `apps/api`: NestJS REST APIs, WebSockets gateway for live listing feed.
- `packages/database`: Drizzle ORM schema, migrations, PostGIS geo-types.
- `packages/shared-types`: Enterprise TypeScript definitions.
- `packages/validation`: Zod runtime validation schemas.
- `infrastructure`: Docker Compose definitions for PostgreSQL + PostGIS and Redis.

