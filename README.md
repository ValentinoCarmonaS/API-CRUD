# API CRUD

![CI](https://github.com/ValentinoCarmonaS/API-CRUD/actions/workflows/ci.yml/badge.svg)
[![Codecov](https://codecov.io/gh/ValentinoCarmonaS/API-CRUD/branch/main/graph/badge.svg)](https://codecov.io/gh/ValentinoCarmonaS/API-CRUD)

RESTful User Management API built with **Node.js**, **Express 5**, and
**MongoDB** (**Mongoose**), featuring **HS256 JWT authentication**, **RBAC +
ownership authorization**, strict input validation, HTTP security headers,
OpenAPI 3.0 documentation, and self-contained **Jest + Supertest** tests backed
by `mongodb-memory-server`.

- **Live Swagger UI (Render):**
  [api-crud-soy5.onrender.com/api-docs](https://api-crud-soy5.onrender.com/api-docs)
- **Live Health Check:**
  [api-crud-soy5.onrender.com/health](https://api-crud-soy5.onrender.com/health)
- **Ownership:** 100% individual backend project.

> **Note:** The live deployment runs on Render's free tier, so the first request
> after inactivity may experience a cold start delay.

## Context and engineering evolution

This project originated as an individual backend MVC exercise (original prompt
kept in [`docs/Enunciado.md`](docs/Enunciado.md) and
[`docs/Assignment.pdf`](docs/Assignment.pdf)).

On 21/12/2026, the codebase underwent a security audit and specification-driven
refactoring (SDD) under human supervision, documented in
[`docs/auditoria-y-refactorizacion/spec.md`](docs/auditoria-y-refactorizacion/spec.md),
[`docs/auditoria-y-refactorizacion/plan.md`](docs/auditoria-y-refactorizacion/plan.md),
and
[`docs/auditoria-y-refactorizacion/tasks.md`](docs/auditoria-y-refactorizacion/tasks.md).
SDD was applied specifically to this audit and refactoring cycle (PR #2), not
retroactively to the initial version.

Across 24 confirmed audit findings and 43 tracked tasks, the refactoring
addressed:

- Plaintext password and `bcrypt` hash leaks in auth and user responses.
- `findByIdAndUpdate()` bypassing Mongoose's `pre('save')` password-hashing
  hook.
- Broken access control (BOLA/BFLA) and role escalation via mass assignment.
- Missing login input validation allowing NoSQL operator payloads.
- Email normalization mismatches between registration and login.
- Missing HTTP hardening (`helmet`, CORS allowlist, `10kb` JSON limit, rate
  limiting, fail-fast env checks, sanitized `500` responses).
- Test suite coupling to an external MongoDB database and Node 16 (`EOL`) root
  Docker image.

## Architecture and key design decisions

Requests flow through explicit layers:

```text
src/server.js -> src/app.js -> src/routes/ -> src/middlewares/ -> src/controllers/ -> src/models/
```

| Decision                                                                               | Rationale                                                                                                   | Trade-off                                                                             |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Separate `createApp()` factory (`src/app.js`) from `src/server.js`                     | Prevents side effects on import during tests and handles fail-fast env, DB connect, and `SIGTERM`/`SIGINT`. | Small bootstrap file overhead instead of a single entrypoint.                         |
| Use `findById()` + allowlisted fields + `user.save()` instead of `findByIdAndUpdate()` | Ensures the `pre('save')` hook re-hashes updated passwords and schema validators run on the real document.  | Two database round-trips (`find` + `save`) instead of one atomic update.              |
| Look up the user in MongoDB inside `authenticate`                                      | Immediately rejects deleted users and reflects role changes without waiting for JWT expiration.             | One primary-key query per authenticated request.                                      |
| Run `authorizeAdminOrSelf` before querying the target user                             | Returns `403` for non-admin access to other IDs, preventing user ID enumeration.                            | Returns `403` even when a non-existent ID is requested by a regular user.             |
| Normalize emails uniformly with `trim().toLowerCase()` across all layers               | Avoids `normalizeEmail()` stripping dots or `+tag` in Gmail and breaking subsequent logins.                 | `user.name@gmail.com` and `username@gmail.com` are treated as distinct addresses.     |
| Run Jest against `mongodb-memory-server` (`src/tests/setup.js`)                        | Executes unit and integration suites deterministically without Atlas credentials or `.env`.                 | Slower startup while booting the in-memory MongoDB binary.                            |
| Base `Dockerfile` on `node:22-slim` with `USER node`                                   | Avoids EOL Node 16, drops root execution, and avoids native `bcrypt` build friction on Alpine.              | Larger image than Alpine.                                                             |
| Register routers explicitly in `src/routes/index.js`                                   | Makes mounted routes obvious and avoids accidental loading of non-router files.                             | New route groups require a manual import instead of dynamic `fs.readdirSync` loading. |

## Security and authorization model

- **Authentication:** `HS256` JWTs signed and verified with explicit
  `algorithms: ['HS256']`. Passwords are hashed with `bcrypt` (cost `10`),
  excluded from queries by default (`select: false`), and stripped along with
  `_id` by `toJSON` / `toObject`.
- **Authorization (RBAC + ownership):**
     - `admin` can create, list, read, update, change roles, and delete users.
     - `user` can only read, update (without `role`), and delete their own
       account. Sending `role` on update returns `403`.
     - Demoting or deleting the last remaining `admin` returns `409 Conflict`.
- **Input validation and error handling:** `express-validator` enforces
  `.isString()` (rejecting NoSQL operator objects), trimmed `name` (2–50 chars),
  valid normalized `email`, `password` (8–72 chars with at least one letter and
  one number), and Mongo `ObjectId` format on `:id`. Duplicate key errors
  (`E11000`) map to `409 Conflict`; unexpected errors return a sanitized `500`
  without stack traces or internal details.
- **HTTP hardening:** `helmet` security headers, `x-powered-by` disabled, `10kb`
  JSON body limit (`413`), configurable rate limiting on `/api` and stricter
  limits on `/api/auth` (`429`), and fail-fast env validation requiring a
  32-character minimum `JWT_SECRET` in `production`.
- **CORS policy (`src/app.js`):** allows requests without an `Origin` header,
  same-origin requests (so Swagger UI works behind reverse proxies without extra
  configuration), and explicit origins listed in `CORS_ORIGIN`. Unlisted origins
  receive `403`.

## API reference

All success responses follow:

```json
{ "success": true, "message": "...", "data": {} }
```

All error responses follow:

```json
{ "success": false, "message": "..." }
```

Validation failures (`400`) include
`"errors": [{ "field": "...", "message": "..." }]`. Serialized user objects
expose `{ id, name, email, role, createdAt, updatedAt }` and never include `_id`
or `password`.

| Method   | Path                 | Access                      | Rules and notes                                                                  | Status codes                             |
| -------- | -------------------- | --------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------- |
| `GET`    | `/health`            | Public                      | Reports API and MongoDB connection state                                         | `200`, `503`                             |
| `GET`    | `/api-docs`          | Public                      | Interactive Swagger UI generated from OpenAPI 3.0 JSDoc                          | `200`                                    |
| `POST`   | `/api/auth/register` | Public (auth rate-limited)  | Always assigns `role: "user"`; returns `{ token, user }`                         | `201`, `400`, `409`, `429`               |
| `POST`   | `/api/auth/login`    | Public (auth rate-limited)  | Uniform `401` message for unknown email or wrong password                        | `200`, `400`, `401`, `429`               |
| `POST`   | `/api/users`         | Bearer JWT (`admin`)        | Creates a user with optional `role` (defaults to `user`)                         | `201`, `400`, `401`, `403`, `409`        |
| `GET`    | `/api/users`         | Bearer JWT (`admin`)        | Query: `page` (`>=1`, default `1`), `limit` (`1–100`, default `10`), `role`      | `200`, `400`, `401`, `403`               |
| `GET`    | `/api/users/:id`     | Bearer JWT (`admin` / self) | `authorizeAdminOrSelf` runs before DB lookup                                     | `200`, `400`, `401`, `403`, `404`        |
| `PUT`    | `/api/users/:id`     | Bearer JWT (`admin` / self) | Requires `name` and `email`; `password`/`role` optional (`role` is `admin`-only) | `200`, `400`, `401`, `403`, `404`, `409` |
| `PATCH`  | `/api/users/:id`     | Bearer JWT (`admin` / self) | Requires at least one allowed field (`name`, `email`, `password`, `role`)        | `200`, `400`, `401`, `403`, `404`, `409` |
| `DELETE` | `/api/users/:id`     | Bearer JWT (`admin` / self) | Blocks deletion of the last remaining `admin`                                    | `200`, `400`, `401`, `403`, `404`, `409` |

`GET /api/users` sorts deterministically by `{ createdAt: -1, _id: -1 }` and
returns `{ users, pagination: { page, limit, total, totalPages } }`.

Swagger UI (`/api-docs`) includes matching `John Doe` examples on
`/api/auth/register` and `/api/auth/login`. Postman collection and environment
files are available at
[`docs/API-CRUD_TP.postman_collection.json`](docs/API-CRUD_TP.postman_collection.json)
and
[`docs/API-CRUD.postman_environment.json`](docs/API-CRUD.postman_environment.json).

## Testing, coverage, and CI

Run the full unit and integration suite (no external MongoDB or `.env`
required):

```bash
npm test
```

Latest verified measurement on `main` (`2026-12-21`):

- **Suites:** 10 passed (7 unit, 3 integration)
- **Tests:** 98 passed, 0 failed, 0 open handles (`--detectOpenHandles`)
- **Measured global coverage:** `94.81%` statements, `87.59%` branches, `89.06%`
  functions, `95.19%` lines
- **Enforced thresholds (`jest.config.js`):** `85%` global minimum across
  statements, branches, functions, and lines using `coverageProvider: 'babel'`
- **HTML report:** `coverage/lcov-report/index.html`

GitHub Actions **CI** (`.github/workflows/ci.yml`) runs on pushes and pull
requests to `main` using Node.js 22 (`ubuntu-latest`):

1. `npm ci`
2. `npm run format:check`
3. `npm test`
4. Conditional Codecov upload when `CODECOV_TOKEN` is configured

## Local setup, environment variables, Docker, and Makefile

### Prerequisites

- **Node.js** `20+` (`>=20.0.0`; `22 LTS` is used in Docker and CI)
- **MongoDB** (local or Atlas) for running the server
- **Docker** and **Docker Compose** (optional)

### Installation

1. Clone the repository:

      ```bash
      git clone https://github.com/ValentinoCarmonaS/API-CRUD.git
      cd API-CRUD
      ```

2. Install dependencies:

      ```bash
      npm install
      ```

3. Copy `.env.example` to `.env` and set your values (`.env.example` ships with
   local development sample values such as `CORS_ORIGIN=http://localhost:3000`,
   `APP_URL=http://localhost:3000`, and `TRUST_PROXY=false`):

      ```bash
      cp .env.example .env
      ```

### Environment variables

| Variable               | Required                    | Default (in code)                                         | Description                                                                                                     |
| ---------------------- | --------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `PORT`                 | No                          | `3000`                                                    | HTTP listening port                                                                                             |
| `NODE_ENV`             | No                          | `development`                                             | `development`, `test`, or `production`                                                                          |
| `DB_URI`               | Yes (outside `test`)        | -                                                         | MongoDB connection string                                                                                       |
| `JWT_SECRET`           | Yes (`32+` chars in `prod`) | -                                                         | Secret key for signing and verifying HS256 JWTs                                                                 |
| `JWT_EXPIRES_IN`       | No                          | `1h`                                                      | JWT expiration duration                                                                                         |
| `CORS_ORIGIN`          | No                          | `""`                                                      | Comma-separated allowlist for cross-origin browser requests (same-origin and no-`Origin` requests stay allowed) |
| `APP_URL`              | No                          | `RENDER_EXTERNAL_URL` (else omitted in Swagger)           | Optional `http(s)` secondary server URL shown in Swagger alongside relative `/`                                 |
| `TRUST_PROXY`          | No                          | `1` in `production` or when `RENDER` is set, else `false` | Express `trust proxy` setting (`true`, `false`, or non-negative integer)                                        |
| `RATE_LIMIT_ENABLED`   | No                          | `true` (`false` in `test`)                                | Enables or disables rate limiting                                                                               |
| `RATE_LIMIT_WINDOW_MS` | No                          | `900000`                                                  | Rate limiting window in milliseconds (15 minutes)                                                               |
| `RATE_LIMIT_MAX`       | No                          | `100`                                                     | Max requests per window on `/api`                                                                               |
| `AUTH_RATE_LIMIT_MAX`  | No                          | `10`                                                      | Max requests per window on `/api/auth`                                                                          |
| `ADMIN_NAME`           | Only for `seed:admin`       | -                                                         | Initial admin display name (2–50 chars)                                                                         |
| `ADMIN_EMAIL`          | Only for `seed:admin`       | -                                                         | Initial admin email                                                                                             |
| `ADMIN_PASSWORD`       | Only for `seed:admin`       | -                                                         | Initial admin password (8–72 chars, at least one letter and one number)                                         |

### Running locally

- **Production mode:** `npm start`
- **Development mode (with reload):** `npm run dev`
- **Seed initial admin:** `npm run seed:admin` (idempotent by email; if a user
  with `ADMIN_EMAIL` already exists, it exits without modifying or promoting it)
- **Formatting:** `npm run format:check` / `npm run format`

### Docker Compose

`docker-compose.yml` builds the non-root `node:22-slim` image and reads `.env`.
It also includes a commented-out optional `mongo:7` service (set
`DB_URI=mongodb://mongo:27017/api-crud` if enabled).

```bash
make build
make up
make down
```

### Makefile targets

| Target         | Command                | Purpose                                           |
| -------------- | ---------------------- | ------------------------------------------------- |
| `build`        | `docker compose build` | Build the Docker image                            |
| `up`           | `docker compose up -d` | Start containers in detached mode                 |
| `down`         | `docker compose down`  | Stop and remove containers                        |
| `dev`          | `npm run dev`          | Start the development server locally              |
| `test`         | `npm test`             | Run Jest unit and integration suites in memory    |
| `seed-admin`   | `npm run seed:admin`   | Create the initial admin from env variables       |
| `format`       | `npm run format`       | Format matching files with Prettier               |
| `format-check` | `npm run format:check` | Check Prettier formatting without modifying files |

## Deployment on Render

The live instance is hosted on Render:

- Swagger UI:
  [https://api-crud-soy5.onrender.com/api-docs](https://api-crud-soy5.onrender.com/api-docs)
- Health check:
  [https://api-crud-soy5.onrender.com/health](https://api-crud-soy5.onrender.com/health)

Because Render sits behind a reverse proxy, the application defaults
`TRUST_PROXY` to `1` whenever `NODE_ENV=production` or `RENDER` is set. This
lets `req.protocol` resolve to `https` so same-origin CORS checks and Swagger UI
requests work behind the proxy. Swagger defaults its primary server entry to
relative `/`, adding `APP_URL` (or `RENDER_EXTERNAL_URL`) only when set to a
valid `http(s)` URL.

Required environment variables for Render deployment:

- `NODE_ENV=production`
- `DB_URI` (MongoDB Atlas or managed MongoDB URI)
- `JWT_SECRET` (at least 32 characters)
- `CORS_ORIGIN` (optional, comma-separated origins for external browser clients)

The free tier spins down on inactivity, so the first request after idle periods
can take longer to respond.

## Project structure

```text
API-CRUD/
├── .agents/                                   # Local SDD rules and agent skills
├── .github/
│   └── workflows/
│       └── ci.yml                             # GitHub Actions CI (Node 22, format, test)
├── docs/
│   ├── API-CRUD.postman_environment.json
│   ├── API-CRUD_TP.postman_collection.json
│   ├── Assignment.pdf                         # Original exercise prompt (EN)
│   ├── Enunciado.md                           # Original exercise prompt (ES)
│   └── auditoria-y-refactorizacion/
│       ├── plan.md                            # Refactoring design & trade-offs
│       ├── spec.md                            # 24 audit findings & requirements
│       └── tasks.md                           # 43 tracked implementation tasks
├── src/
│   ├── config/
│   │   ├── env.js                             # Env parsing and fail-fast validation
│   │   └── mongo.js                           # Mongoose connect/disconnect helpers
│   ├── controllers/
│   │   ├── auth.js                            # Register/login handlers & OpenAPI JSDoc
│   │   └── users.js                           # User CRUD handlers & OpenAPI JSDoc
│   ├── middlewares/
│   │   ├── auth.js                            # JWT verification, RBAC, anti-enumeration
│   │   ├── errorHandler.js                    # 404 and centralized error mapping
│   │   ├── rateLimiter.js                     # Configurable /api and /api/auth limiters
│   │   └── validateUser.js                    # express-validator schemas & sanitizers
│   ├── models/
│   │   ├── index.js
│   │   └── nosql/
│   │       └── user.js                        # User schema, hashing hook, DTO transform
│   ├── routes/
│   │   ├── auth.js
│   │   ├── index.js                           # Explicit router mounting
│   │   └── users.js
│   ├── tests/
│   │   ├── helpers/
│   │   │   └── memoryDb.js                    # In-memory MongoDB lifecycle helper
│   │   ├── integration/
│   │   │   ├── app.test.js
│   │   │   ├── auth.test.js
│   │   │   └── users.test.js
│   │   ├── unit/
│   │   │   ├── authMiddleware.test.js
│   │   │   ├── env.test.js
│   │   │   ├── errorHandler.test.js
│   │   │   ├── mongo.test.js
│   │   │   ├── seedAdmin.test.js
│   │   │   ├── server.test.js
│   │   │   └── userModel.test.js
│   │   └── setup.js                           # Jest setup with mongodb-memory-server
│   ├── utils/
│   │   ├── appError.js                        # Operational error class
│   │   └── seedAdmin.js                       # Idempotent admin seed CLI
│   ├── app.js                                 # Pure Express app factory
│   └── server.js                              # Fail-fast bootstrap & graceful shutdown
├── swagger/
│   └── swagger.js                             # OpenAPI 3.0 builder and schemas
├── .dockerignore
├── .env.example
├── .gitignore
├── .prettierignore
├── docker-compose.yml
├── Dockerfile
├── jest.config.js
├── LICENSE
├── Makefile
├── package.json
└── README.md
```

## Known limitations and trade-offs

- **In-memory rate limiting:** counters live in process memory
  (`express-rate-limit` default store), so they reset on restart and are not
  shared across multiple instances.
- **Database lookup on every authenticated request:** `authenticate` queries
  MongoDB by ID on each call to detect deleted accounts and role changes
  immediately, trading extra DB reads for stronger revocation guarantees.
- **No refresh tokens or denylist:** authentication uses a single access JWT
  (`1h` default); an issued token remains valid until expiration unless the user
  record is deleted.
- **`seed:admin` does not promote existing accounts:** it checks only by email
  and skips creation if a regular user already owns `ADMIN_EMAIL`.
- **Render free-tier cold starts:** the live demo sleeps after periods of
  inactivity.

## License

[MIT](LICENSE)
