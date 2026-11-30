# QFast — Setup, Testing and Deployment

## 1. Run locally

Requirements: Node 20+ (22 works), npm 10, PostgreSQL 14+ (or Docker).

```bash
npm install
cp .env.example .env            # then set JWT_SECRET and JWT_REFRESH_SECRET (see the file)
docker compose up -d db         # or point DATABASE_URL at your own PostgreSQL
npm run db:generate
npm run db:deploy               # applies all migrations
npm run db:seed                 # plans and entitlements (required)
npm run build --workspace=@qfast/shared
npm run dev                     # API on :3001, web on :3002
```

Optional demo restaurant (menu, tables, orders, reviews; **local databases only**):

```bash
ALLOW_LOCAL_MARKETING_SEED=1 npm run db:seed:marketing
```

The demo owner's login and password are printed to the console.

Open http://localhost:3002, register, create a restaurant, then use **Point of sale**.
API docs: http://localhost:3001/api/docs (development only).

## 2. Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | — | PostgreSQL connection string |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | yes | — | ≥32 random characters each; the API refuses to boot otherwise |
| `FRONTEND_URL` | yes in prod | — | Dashboard origin; always allowed by CORS |
| `CORS_ORIGINS` | no | empty | Extra allowed origins, comma-separated |
| `PORT` | no | 3001 | API port |
| `NODE_ENV` | yes in prod | — | `production` disables LAN CORS and Swagger |
| `THROTTLE_LIMIT_PER_MINUTE` | no | 600 | Per-IP limit for most routes |
| `TRUST_PROXY` | no | true | Set `false` if the API is not behind a proxy |
| `ENABLE_API_DOCS` | no | false | Expose Swagger in production |
| `NEXT_PUBLIC_API_URL` | yes for web build | — | API base URL baked into the web build |

Never commit `.env`. It is git-ignored.

## 3. Tests

```bash
npm test                                  # API unit tests (no database)
TEST_DATABASE_URL=postgresql://user@localhost:5432/qfast_test npm run test:integration
npm run typecheck
```

The integration suite **drops and recreates** the database it is given. It refuses to run unless the database name contains `test`.

## 4. Build

```bash
npm run build --workspace=@qfast/shared
npm run build --workspace=@qfast/api      # -> apps/api/dist
npm run build --workspace=@qfast/web      # -> apps/web/.next
```

## 5. First deployment of this version to an existing database

The production database was created with `prisma db push`, so it has no migration history. Do this **once**:

1. **Back up** the database (`pg_dump -Fc "$PROD_URL" > qfast-$(date +%F).dump`).
2. Confirm production matches the baseline (`0_init` = the schema at commit `a1d66f1`):
   ```bash
   cd packages/database
   npx prisma migrate diff --from-url "$PROD_URL" \
     --to-migrations prisma/migrations --shadow-database-url "$SCRATCH_DB_URL" --script
   ```
   Expected output: only the statements of `20261130000000_pos_payments_inventory`. If you see anything else, production has drifted — stop and reconcile first.
3. Mark the baseline as applied, then apply the new migration:
   ```bash
   DATABASE_URL="$PROD_URL" npx prisma migrate resolve --applied 0_init
   DATABASE_URL="$PROD_URL" npx prisma migrate deploy
   ```
4. Deploy the API, then the web app.

From then on, every deploy runs `prisma migrate deploy` (the Docker image does this at start-up).

## 6. Deploying

**API (Render, Railway, Fly, a VM — any Docker host):**
```bash
docker build -f apps/api/Dockerfile -t qfast-api .
docker run -p 3001:3001 --env-file .env.production qfast-api
```
Health check path: `/api/v1/health` (checks the database). Liveness: `/api/v1/health/live`.
Run **one** instance until the Socket.IO Redis adapter is added (see ARCHITECTURE §6).

Without Docker: `npm ci && npm run db:generate && npm run build --workspace=@qfast/shared && npm run build --workspace=@qfast/api && npm run db:deploy && node apps/api/dist/main.js`.

**Web (Netlify per `netlify.toml`, or Vercel):** set `NEXT_PUBLIC_API_URL` to the API's public URL and build `apps/web`. Set the API's `FRONTEND_URL` to the web origin.

## 7. Backups and recovery

- Enable your provider's daily automated backups with point-in-time recovery (Render, Neon, RDS and Supabase all offer it). Keep at least 7 days.
- Before every migration: take a manual `pg_dump -Fc`.
- Restore: `pg_restore --clean --no-owner -d "$TARGET_URL" qfast-YYYY-MM-DD.dump`, then start the API (migrations are idempotent).
- Test a restore into a scratch database at least once a quarter.
- Images live in the database (`MediaAsset`), so database backups include them.

## 8. Monitoring

- Point an uptime checker at `/api/v1/health` (returns 503 when the database is unreachable).
- API logs go to stdout via Nest's logger; your host captures them. Structured logging and error tracking (Sentry) are roadmap item R-18.

## 9. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| API exits with "JWT_SECRET must be a unique secret…" | Set both secrets to ≥32 random characters |
| Browser shows CORS errors in production | Add the web origin to `FRONTEND_URL` or `CORS_ORIGINS` |
| `EPERM … query_engine-windows.dll.node` during `prisma generate` | A running API holds the engine file; stop it and retry |
| `migrate deploy` tries to create existing tables | Production was not baselined; see §5 |
| Bills show 0 tax | Set each dish's GST rate in the menu editor |
| Kitchen screen not updating instantly | Socket blocked by a proxy; the screen still refreshes every 5 s. Allow WebSocket upgrades on `/socket.io/` |
| 429 Too Many Requests at a busy outlet | Many tablets share one public IP; raise `THROTTLE_LIMIT_PER_MINUTE` |
