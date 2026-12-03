# HookFlow

A webhook delivery and monitoring platform for developers. Your application sends
HookFlow one event; HookFlow delivers it as a signed HTTP request to every
subscribed endpoint, retries temporary failures, and records every attempt.

> **In active development.** The core delivery flow works locally; several planned
> features are not built yet. See [Project status](#project-status).

## The problem

Sending a webhook looks like one HTTP request, until the receiver is down, slow or
returns an error. A reliable sender also has to retry sensibly, survive its own
crashes, prove to the receiver that a request is genuine, avoid being tricked into
calling internal addresses, and show what happened. HookFlow handles those parts.

## What works today

- **Accounts:** register, sign in and out, with HTTP-only session cookies.
- **API keys:** create and revoke; each key is shown once and stored only as a hash.
- **Endpoints:** create, edit, pause, delete, rotate the signing secret, send a test.
- **Events:** authenticated ingestion with idempotency keys and a size limit.
- **Delivery:** background workers, HMAC signatures, retries with backoff, recovery
  of missed work, manual retry.
- **Dashboard:** an overview with success rate, response time, daily volume and
  endpoint health; endpoints, events, a filterable delivery log with attempt history,
  API keys. New accounts see a setup checklist.

## Architecture

```mermaid
flowchart LR
    Browser[Dashboard<br/>Next.js] -- session cookie --> API[API<br/>Express]
    App[Your application] -- API key --> API
    API -- 1. save event and deliveries --> DB[(PostgreSQL)]
    API -- 2. queue delivery ID --> Queue[(Redis<br/>BullMQ)]
    Queue --> Worker
    Worker <-- claim, record attempt --> DB
    Worker -- signed POST --> Receiver[Your endpoint]
    Worker -- retries and recovery --> Queue
```

### Design decisions

| Decision | Reason | Trade-off |
|---|---|---|
| PostgreSQL is the source of truth; a job carries only a delivery ID | The worker always reads current data, and losing Redis loses no work | An extra database read per attempt |
| One job is one attempt; the database schedules retries | Retry state is visible and queryable | BullMQ's built-in retries are not used |
| A conditional update "claims" a delivery before sending | Only one worker can send it, even with duplicate or stalled jobs | A crashed worker leaves a claim that must be recovered |
| Save first, then queue; a periodic sweep repairs gaps | PostgreSQL and Redis can't share a transaction | Not a transactional outbox: a lost job can wait about a minute |
| Endpoints are soft-deleted | Delivery history survives | Every endpoint query must exclude deleted rows |

### Repository layout

| Path | Contents |
|---|---|
| `apps/web` | Landing page and dashboard (Next.js App Router, Tailwind, shadcn/ui) |
| `apps/api` | REST API (Express) |
| `apps/worker` | Delivery worker, recovery sweep, sample receiver |
| `packages/db` | Prisma schema, migrations and client |
| `packages/queue` | Queue names and job contract shared by API and worker |
| `packages/security` | Signatures, secret encryption, URL safety checks |
| `packages/logger` | Structured logging with redaction |
| `packages/shared` | TypeScript types shared across apps |
| `scripts` | Build clean-up and the production smoke check |

Each package offers its TypeScript source to development tools and its compiled code
to Node, chosen by the `hookflow-source` export condition. Development servers, tests
and type checks therefore see edits without a build.

**Stack:** TypeScript, Next.js 16, React 19, Tailwind CSS 4, Express 4, Zod 3,
Prisma 7, PostgreSQL, BullMQ 6, Redis 7, Vitest, pnpm workspaces.

## Run it locally

### Prerequisites

- Node.js 22.13 or newer (developed on Node 24)
- pnpm 11
- Docker, for Redis
- A PostgreSQL database: [Neon](https://neon.tech) or a local one

### 1. Install

```bash
git clone https://github.com/arijitk930/hookflow.git
cd hookflow
pnpm install
```

### 2. Start Redis and, if needed, PostgreSQL

```bash
docker compose up -d redis      # Redis on localhost:6380

# Only if you are not using Neon:
docker run -d --name hookflow-postgres -e POSTGRES_PASSWORD=hookflow -e POSTGRES_DB=hookflow -p 127.0.0.1:5432:5432 postgres:17-alpine
```

### 3. Configure

Copy the example file (`cp .env.example .env`, or `Copy-Item .env.example .env` in
PowerShell), then set:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Connection string used by the apps (Neon: the pooled one) |
| `DATABASE_URL_UNPOOLED` | Connection string used by migrations (Neon: the direct one) |
| `ENCRYPTION_KEY` | 64 hex characters; encrypts endpoint signing secrets |
| `JWT_SECRET`, `SESSION_SECRET` | Random strings. Required at startup but not used yet |
| `SSRF_ALLOWED_PRIVATE_HOSTS` | `localhost:4100`, to deliver to the sample receiver |

For the local PostgreSQL above, both connection strings are
`postgresql://postgres:hookflow@localhost:5432/hookflow`.

Generate a random value with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The `AWS_*` storage variables must be present, but their placeholder values are
enough: no feature uses object storage yet. With placeholders, the health check
reports storage as disconnected.

### 4. Create the database schema

```bash
pnpm --filter @hookflow/db db:generate
pnpm --filter @hookflow/db db:migrate:deploy
```

There is no seed data yet; register an account in the dashboard.

### 5. Start the three apps

Each in its own terminal:

```bash
pnpm --filter @hookflow/api dev       # http://localhost:4000
pnpm --filter @hookflow/worker dev
pnpm dev                              # dashboard: http://localhost:3001
```

The landing page is at `/` and the signed-in dashboard under `/dashboard`. Open the app at
`localhost`, not `127.0.0.1`: the API only accepts browser
requests from `WEB_ORIGIN`. To point the dashboard at a different API address, set
`NEXT_PUBLIC_API_URL` in `apps/web/.env.local`.

### Test password recovery locally

Run `docker compose --profile recovery up -d mailpit` to start the local inbox.
Set `SMTP_URL=smtp://127.0.0.1:1025` and
`PASSWORD_RESET_FROM=no-reply@example.test` in the root `.env`. Apply the database
migrations from step 4, then restart the API.
Register a test account, use **Forgot password?** on the sign-in screen, and open
the reset message in [Mailpit](http://localhost:8025).

For deployment, set both variables to your SMTP connection URL and an authorised
sender address. Use implicit TLS (`smtps://`) or an SMTP server that supports
STARTTLS. Links use the configured `WEB_ORIGIN`, expire after 30 minutes, and can
only be used once. A successful reset signs out existing sessions.

## Build for production

```bash
pnpm install --frozen-lockfile
pnpm build                                        # also generates the database client
pnpm --filter @hookflow/db db:migrate:deploy      # once per release, before starting

pnpm --filter @hookflow/api start                 # node dist/server.js
pnpm --filter @hookflow/worker start              # node dist/main.js
pnpm --filter web start                           # http://localhost:3001
```

- Set `NODE_ENV=production`, leave `SSRF_ALLOWED_PRIVATE_HOSTS` empty, and serve the
  dashboard and API over HTTPS: the session cookie is then `Secure`.
- Set `NEXT_PUBLIC_API_URL` **before** building; it is fixed into the dashboard.
- `pnpm --filter @hookflow/api deploy --prod <folder>` (and the same for the worker),
  run after a build, makes a folder holding only compiled code and production
  dependencies. Run `node dist/server.js` or `node dist/main.js` in it, with settings
  supplied as environment variables.
- Migrations need the Prisma CLI, a development dependency, so run them from the full
  repository rather than from a packaged folder.

`pnpm smoke:production` builds the backend, packages it, checks production-mode
behaviour, then delivers a signed webhook to a local receiver in development mode. It
needs Redis and a migrated **development** database, removes the accounts it creates,
and refuses to run while any delivery there is unfinished.

There is no Docker image, continuous integration or hosted deployment yet.

## Try it

1. Register, then add the endpoint `http://localhost:4100/hook` subscribed to
   `order.created`. Copy its signing secret.
2. Start the sample receiver with that secret:

   ```bash
   # bash
   WEBHOOK_SECRET=whsec_... pnpm --filter @hookflow/worker receiver
   ```
   ```powershell
   # PowerShell
   $env:WEBHOOK_SECRET = "whsec_..."
   pnpm --filter @hookflow/worker receiver
   ```

3. Click **Send test**, or create an API key under **Settings** and send an event.

Add a status code to see failures: `receiver 503` is retried, `receiver 400` fails
immediately and offers **Retry**.

## Send an event

```bash
curl -i http://localhost:4000/api/v1/events \
  -H "Authorization: Bearer hf_live_..." \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-123-created-v1" \
  -d '{"type":"order.created","data":{"orderId":"ord_123","amount":1499,"currency":"INR"}}'
```

```powershell
Invoke-RestMethod http://localhost:4000/api/v1/events -Method Post -ContentType application/json `
  -Headers @{ Authorization = "Bearer hf_live_..."; "Idempotency-Key" = "order-123-created-v1" } `
  -Body '{"type":"order.created","data":{"orderId":"ord_123","amount":1499,"currency":"INR"}}'
```

The API answers `202 Accepted` once the event is saved:

```json
{
  "ok": true,
  "data": {
    "id": "…",
    "type": "order.created",
    "status": "accepted",
    "deliveriesCreated": 1,
    "createdAt": "…"
  }
}
```

- `type`: lowercase words joined by dots, up to 128 characters.
- `data`: a JSON object. The request is limited to 256 KB by default, and nesting to
  32 levels.
- `Idempotency-Key` (optional): repeating it returns the original event, marked with
  the `Idempotent-Replayed: true` header, and creates no new deliveries.

## Receive and verify a webhook

HookFlow sends a `POST` with this body:

```json
{ "id": "…", "type": "order.created", "createdAt": "…", "data": { "orderId": "ord_123" } }
```

| Header | Value |
|---|---|
| `X-HookFlow-Event-Id` | Same for every attempt of one event |
| `X-HookFlow-Timestamp` | Seconds since 1970, new for each attempt |
| `X-HookFlow-Signature` | `v1=` + hex HMAC-SHA256 of `<timestamp>.<raw body>` |

The key is the endpoint's whole `whsec_…` string. Verify before parsing the body:

```js
const { createHmac, timingSafeEqual } = require("node:crypto");

/** `rawBody` must be the exact bytes received, before any JSON parsing. */
function isFromHookFlow(secret, headers, rawBody) {
  const timestamp = headers["x-hookflow-timestamp"];
  const signature = headers["x-hookflow-signature"];
  if (!timestamp || !signature) return false;

  // Reject old requests (5 minutes), which limits replay
  if (!(Math.abs(Date.now() / 1000 - Number(timestamp)) <= 300)) return false;

  const expected = Buffer.from(
    "v1=" + createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest("hex")
  );
  const received = Buffer.from(signature);
  // Constant-time comparison; lengths must match first
  return received.length === expected.length && timingSafeEqual(received, expected);
}
```

A complete receiver is in
[`apps/worker/examples/receiver.ts`](apps/worker/examples/receiver.ts).

**Delivery is at-least-once.** If your response is lost, HookFlow sends the event
again, so remember processed event IDs and ignore repeats. Reply quickly with a
`2xx` and do slow work afterwards.

## Delivery and retries

| Result of an attempt | What happens |
|---|---|
| `2xx` | Succeeded |
| `408`, `429`, `5xx`, timeout, network error | Retried |
| Redirects (`3xx`), other `4xx`, forbidden address | Failed at once |
| Endpoint paused or deleted | Failed without sending |

- A round is up to **5 attempts**, waiting about 5 s, 30 s, 2 min and 10 min, each
  varied by ±20%.
- A valid `Retry-After` header can lengthen a wait, up to one hour.
- Each attempt times out after 10 seconds by default.
- **Manual retry** gives a failed delivery another round, up to 30 attempts in total.
  Attempt numbers continue, so history is kept.
- **Recovery** runs every 30 seconds. It re-queues deliveries more than 30 seconds
  overdue, and counts a send abandoned for 60 seconds (a crashed worker) as a failed
  attempt.

## API

All routes are under `/api/v1`. Errors have the shape
`{ "ok": false, "error": { "code", "message", "details" } }`.

| Method and path | Authentication |
|---|---|
| `POST /auth/register`, `POST /auth/login` | None |
| `POST /auth/forgot-password` | None |
| `POST /auth/reset-password` | One-time reset token |
| `POST /auth/logout`, `GET /auth/me` | Session |
| `POST /api-keys`, `GET /api-keys`, `DELETE /api-keys/:id` | Session |
| `POST /endpoints`, `GET /endpoints` | Session |
| `GET`, `PATCH`, `DELETE /endpoints/:id` | Session |
| `POST /endpoints/:id/rotate-secret`, `POST /endpoints/:id/test` | Session |
| `POST /events` | API key |
| `GET /events`, `GET /events/:id` | Session |
| `GET /deliveries`, `GET /deliveries/:id` | Session |
| `GET /deliveries/:id/attempts`, `POST /deliveries/:id/retry` | Session |
| `GET /analytics/overview` | Session |
| `GET /health` | None |

`GET /events` accepts `type`, `from`, `to`, `limit` (1–100) and `cursor`.
`GET /deliveries` also accepts `status` and `endpointId`. `from` and `to` are ISO-8601
times and refer to when the event was received.

`GET /analytics/overview` accepts `days` (`7` or `30`) and `timeZone` (such as
`Asia/Kolkata`; default `UTC`).

### Overview figures

The figures are counted from the database on each request and cover events received
on those days, including today, the same rule as the delivery log.

| Figure | Definition |
|---|---|
| Success rate | Succeeded ÷ finished (succeeded or failed), rounded down |
| Average response time | Attempts that got an HTTP response; timeouts and connection failures are counted separately |
| Endpoint health | Success rate of at least 95% is healthy, at least 50% degraded, otherwise failing; paused and no data are shown as such |

Test deliveries are included. Deleted endpoints count in the totals but are not listed
under endpoint health.

## Security

| Area | Measure |
|---|---|
| Passwords | Argon2id |
| Sessions | Random token in an HTTP-only, SameSite=Lax cookie (Secure in production); only its hash is stored |
| API keys | 256-bit random; only a SHA-256 hash is stored |
| Signing secrets | Encrypted with AES-256-GCM; the key stays outside the database |
| Access control | Dashboard reads and writes are scoped to the signed-in user |
| Browser requests | CORS limited to the dashboard, plus an Origin check on state changes |
| Abuse limits | Rate limits on sign-in, ingestion, rejected keys, tests and retries; caps of 10 active keys and 50 endpoints |
| Stored responses | Credentials are masked before a receiver's response is saved (see below) |
| Logs | Sensitive fields redacted; destination URLs are not logged by the worker |

### Masking stored responses

A receiver's reply is untrusted text that may echo credentials. Before saving it, the
worker masks:

- the endpoint's signing secret and long query values from its URL;
- private keys, JSON Web Tokens, `Bearer` and `Basic` credentials, keys with common
  prefixes, and passwords inside connection addresses;
- values of fields, parameters and header lines whose name ends in `password`,
  `secret`, `token`, `api_key`, `authorization` or `cookie`.

A secret that crosses the size limit is masked too. Pattern matching **cannot catch
everything**: encoded secrets and unlabelled random values are stored as received, and
personal data is not masked. Some harmless values in fields with these names are masked.
Responses saved by earlier versions are not rewritten. Event payloads are stored and
shown as you sent them.

### Server-side request forgery (SSRF)

Users choose where HookFlow sends requests, so destinations are restricted:

- Private, loopback, link-local, multicast, reserved and cloud metadata addresses are
  refused. Every address a name resolves to must be public.
- The check runs when an endpoint is saved **and again before every attempt**.
- The connection is pinned to the checked addresses, which blocks DNS rebinding.
- Redirects are not followed.
- Time and captured response size are limited.
- Plain `http` and the private-host exemption are development only.

HookFlow has not had an independent security review. Network-level egress rules are
still advisable for a real deployment.

## Tests

```bash
pnpm test         # needs the database and Redis running
pnpm typecheck
pnpm lint
pnpm build
```

The suite has 395 tests covering authentication, access isolation, idempotency, URL
safety, signatures, retry rules, concurrency, recovery, manual retry, delivery listing,
response masking and overview figures.

- Two tests need real Neon object storage. With a local database and placeholder
  storage values, those 2 fail and the rest are expected to pass.
- Tests write to the database in `DATABASE_URL` and clean up their own rows. Use a
  separate database, and stop your development worker while testing.
- If Redis is not running, the tests hang instead of failing.

## Learning scripts

Small experiments showing how BullMQ behaves (Redis must be running):

```bash
pnpm --filter @hookflow/worker learn:basics      # jobs, workers, retries
pnpm --filter @hookflow/worker learn:peek        # what is stored in Redis
pnpm --filter @hookflow/worker learn:stalled     # what happens when a worker dies
pnpm --filter @hookflow/worker learn:scheduler   # repeating jobs
```

## Interface

The web app uses [shadcn/ui](https://ui.shadcn.com) components (Radix primitives) styled
with Tailwind CSS. Colours come from theme tokens in `apps/web/src/app/globals.css`, with
a dark theme by default and a light theme behind a toggle. Animations use the `motion`
library and stop for visitors who prefer reduced motion. The animated preview on the
landing page is an illustration with made-up names, not live data.

## Known limitations

- Rate limits are held in memory, so they apply per API process.
- Masking of stored responses is pattern-based and can miss secrets.
- Large backlogs are recovered 100 deliveries of each kind per sweep.
- The session cookie requires the dashboard and API to be on the same site.

## Project status

**HookFlow is in active development.** Interfaces and the database schema may still
change, and it is not ready for production use.

Planned next:

- [ ] OpenAPI documentation
- [ ] Database seed data and root database scripts
- [ ] Continuous integration and deployment
- [ ] Separate test database and automated browser tests
