# Inbounce

A form backend as a service — collect structured form submissions via a single HTTP endpoint, no backend code required.

Define a schema, get a public slug, start receiving submissions in minutes. Works with plain HTML forms, `fetch`, or `curl`.

---

## How it works

1. **Create an app** in the dashboard → receive a unique `slug` and `api_key`
2. **Define a schema** — fields, types, required/unique constraints
3. **Submit data** — `POST /api/submit/<form-slug>` (local) or `POST https://api.<domain>/submit/<form-slug>` (prod) with API key

**Local development:**
```bash
POST http://localhost:1355/api/submit/<form-slug>
Authorization: Bearer <your-api-key>
Content-Type: application/json

{ "name": "Alice", "email": "alice@example.com" }
```

**Production:**
```bash
curl -X POST 'https://api.inbounce.app/submit/<form-slug>' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <your-api-key>' \
  -d '{
    "name": "Alice",
    "email": "alice@example.com"
  }'
```

The `slug` is a **public** form identifier (read-only in dashboard). It is required in the path (`/submit/<form-slug>`) so each request names its target form; it must match the form the API key belongs to. The `api_key` is used for authentication. Submissions are rate-limited to 30 req/min per IP per API key.

---

## Plain HTML form (no JavaScript)

**Note:** HTML forms cannot set Authorization headers, so you'll need JavaScript for production use. For local testing:

```html
<form action="http://localhost:1355/api/submit/<form-slug>" method="POST">
  <input type="text"  name="name"  required />
  <input type="email" name="email" required />
  <!-- honeypot — leave empty, bots fill it, we discard silently -->
  <input type="text" name="_hp" style="display:none" tabindex="-1" />
  <button type="submit">Send</button>
</form>
```

---

## Stack

|| Layer    | Tech                          |
||----------|-------------------------------|
|| Backend  | Node.js 22 + Fastify 5 + TypeScript |
|| Frontend | React 18 + Vite 6 + Tailwind  |
|| Database | Cloudflare D1                 |
|| Deploy   | Cloudflare Workers            |

---

## Architecture

### Per-App Data Isolation

Each app has its own dedicated tables to avoid contention:

- **`sef_<slug>`** — Schema field definitions for that app
- **`sub_<slug>`** — Submissions for that app

This eliminates bottlenecks and improves concurrency under high load.

### In-Memory Caching

Two caches reduce database queries and improve performance:

- **Schema Cache** — Compiled Zod validators per app (rebuilt on schema change, hourly reset)
- **App Metadata Cache** — API keys, allowed origins per app (hourly refresh, set on demand)

### Slug-Based Public APIs

The `slug` is a human-readable, immutable identifier:
- Format: `app-name-<6-hex-chars>` (e.g., `my-form-a1b2c3`)
- 16M combinations for collision avoidance
- Read-only in dashboard (set at creation)
- Used in all public URLs instead of UUIDs

### Rate Limiting

Rate limiting uses **`ip:api_key`** combination:
- Limit: 30 requests/minute per IP per API key
- Silently accepts requests beyond the limit (returns `{ ok: true }`)

### Architecture

**Local Development:**
- Admin Dashboard: `http://localhost:1355/`
- Backend API: `http://localhost:1355/api/*`
- Public Submit: `http://localhost:1355/api/submit/<form-slug>`

**Production:**
- Admin Dashboard: `https://manage.inbounce.app/` (or `www.inbounce.app`)
- Backend API: `https://manage.inbounce.app/api/*` (for admin operations)
- Public Submit: `https://api.inbounce.app/submit/<form-slug>` (dedicated subdomain for public submissions)

The frontend automatically detects the environment and shows the correct endpoint in the embed snippets.

---

## Project layout

```
services/
  backend/      Fastify API (submissions, apps, schema, auth)
    src/
      core/     Database, caching, schema validation, slug generation
      http/     Routes & middleware (auth, CORS, rate limiting)
      index.ts  Server entry point
  frontend/     React admin dashboard (TypeScript)
  landing/      Marketing site
Dockerfile      Multi-stage build (builder → prod)
docker-compose.yml  Local dev environment
start.sh        Container entrypoint (Node + Caddy)
railway.json    Railway deploy config
tsconfig.json   Root TypeScript config with path aliases
```

---

## Development

### TypeScript

The project is **100% TypeScript** with strict compiler options:

```sh
# Type check all services
npm run type-check

# Build all services
npm run build
```

### Local development

```sh
# Install dependencies
npm --prefix services/backend install
npm --prefix services/frontend install

# Start backend (port 3000, hot-reload via tsx)
npm --prefix services/backend run dev

# Start frontend dev server (port 5173)
npm --prefix services/frontend run dev
```

Or use Docker Compose:

```sh
docker compose up
```

---

## Self-hosting on Railway

1. Fork / clone the repo
2. Create a Railway project and link it to the repo
3. Set the required environment variables:

|| Variable | Description |
||---|---|
|| `ADMIN_KEY` | Password to log in to the admin dashboard |
|| `SESSION_SECRET` | Secret used to sign session cookies (min 32 chars) |
|| `SQLITE_HUB_URL` | Base URL of your sqlite-hub instance |
|| `SQLITE_HUB_DB` | Database name on sqlite-hub |
|| `SQLITE_HUB_SERVICE_SECRET` | Service-to-service auth secret for sqlite-hub |

Railway will build the Docker image and expose port `8080` automatically.

## Deploying the app to Cloudflare Workers

The `inbounce-app` Worker serves the dashboard through Workers Static Assets and handles API requests in the Workers runtime. It stores apps, form schemas, and submissions in Cloudflare D1. The landing page has its own deployment.

Apply D1 migrations before deploying code that needs them. On the first deployment, pass a private JSON file containing `ADMIN_KEY` and `SESSION_SECRET` (at least 32 characters). Keeping the same session secret preserves session cookies on the same dashboard hostname.

```sh
npm ci
npm --prefix services/backend ci
npm --prefix services/frontend ci
npx wrangler d1 migrations apply inbounce --remote
npm run deploy:worker -- --secrets-file /path/to/inbounce-secrets.json
```

The dashboard runs at `manage.inbounce.app`. Forms post to `api.inbounce.app/submit/<form-slug>` with a bearer API key. The landing page still uses its original waitlist URL. The Worker maps only that path to the dedicated waitlist form (`WAITLIST_SLUG`) using the `WAITLIST_API_KEY` secret. If that form's key rotates, update the Worker secret as well.

For local testing, put development credentials in an ignored `.dev.vars` file, run `npx wrangler d1 migrations apply inbounce --local`, and then run `npm run dev:worker`.

---

## API reference

|| Method | Path | Auth | Description |
||--------|------|------|-------------|
|| `POST` | `/api/submit` | API Key (Bearer) | Submit form data |
|| `GET` | `/api/apps` | Session | List apps |
|| `POST` | `/api/apps` | Session | Create app (auto-generates slug) |
|| `GET` | `/api/apps/:slug` | Session | Get app + schema |
|| `PUT` | `/api/apps/:slug` | Session | Update app (name, description, origins) |
|| `DELETE` | `/api/apps/:slug` | Session | Delete app + all submissions |
|| `POST` | `/api/apps/:slug/rotate-key` | Session | Rotate API key |
|| `GET` | `/api/apps/:slug/schema` | Session | List schema fields |
|| `PUT` | `/api/apps/:slug/schema` | Session | Update schema |
|| `GET` | `/api/apps/:slug/submissions` | Session | List submissions (paginated) |
|| `GET` | `/api/apps/:slug/submissions/stats` | Session | Submission stats (today, week, month) |
|| `GET` | `/api/apps/:slug/submissions/distribution` | Session | Field value distribution |
|| `DELETE` | `/api/apps/:slug/submissions/:id` | Session | Delete single submission |
|| `DELETE` | `/api/apps/:slug/submissions` | Session | Clear all submissions |
|| `POST` | `/api/auth/login` | None | Admin login |
|| `DELETE` | `/api/auth/logout` | Session | Logout |
|| `GET` | `/health` | None | Health check |

---

## Performance

With per-app tables and in-memory caching:

- **Submission latency**: ~50ms (including schema validation, idempotency checks, geo IP lookup)
- **Query performance**: O(1) with in-memory schema cache (eliminates DB round-trip)
- **Concurrency**: No contention on shared submission table — each app is isolated
- **Cache hit rate**: 95%+ on typical workloads (hourly refresh, event-driven invalidation)

---

## License

ISC
