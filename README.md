# KNT Industries app

Mobile-first business management app for KNT Industries. Installable web app (PWA), hosted free on GitHub Pages, data in Supabase Postgres with row level security.

## Stack

- React 18 + TypeScript + Vite
- Supabase: Postgres, Auth, private Storage
- Installable PWA (manifest + service worker, offline shell)
- Money stored as integer cents everywhere; AUD; Australia/Brisbane; weeks Monday to Sunday

## Local

```
npm install
npm run dev
npm run build
```

`src/lib/env.ts` holds the Supabase URL and the public anon key. The anon key is public by design: every table is protected by row level security in the database.

## Database

Migrations live in `supabase/migrations` and are applied in order:

1. `0001_core.sql` - profiles, roles, role permissions, app settings, audit log, first-account-becomes-owner trigger.

## Build stages

1. Structure, design system, auth, database skeleton (this build)
2. Home dashboard and finance
3. Weekly rent and payment allocation
4. Members and permissions
5. Workshop and vehicles
6. Merchandise
7. Tasks, approvals, bookings
8. Content, events, documents, business planning
9. Reporting, imports, integrations

## Versioning

Every build keeps a copy and bumps `APP_VERSION` in `src/lib/version.ts`, which is shown on the More screen.
