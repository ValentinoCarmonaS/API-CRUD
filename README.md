# API CRUD

![CI](https://github.com/ValentinoCarmonaS/API-CRUD/actions/workflows/ci.yml/badge.svg)
[![Codecov](https://codecov.io/gh/ValentinoCarmonaS/API-CRUD/branch/main/graph/badge.svg)](https://codecov.io/gh/ValentinoCarmonaS/API-CRUD)

RESTful User Management API built with **Node.js**, **Express 5**, and
**MongoDB** (**Mongoose**), featuring **HS256 JWT authentication**, **RBAC +
ownership authorization**, strict input validation, HTTP hardening, OpenAPI 3.0
documentation, and self-contained **Jest + Supertest** suites using
`mongodb-memory-server`.

- **Live Swagger UI:**
  [api-crud-soy5.onrender.com/api-docs](https://api-crud-soy5.onrender.com/api-docs)
  (Render free tier; may cold-start after inactivity)
- **Live Health Check:**
  [api-crud-soy5.onrender.com/health](https://api-crud-soy5.onrender.com/health)

## Features

- **User CRUD:** Create, list (paginated and filtered), read, replace (`PUT`),
  partially update (`PATCH`), and delete users.
- **Authentication:** Register and login with `bcrypt` hashing, uniform email
  normalization (`trim` + `lowercase`), and `HS256` JWTs verified against the
  database on every request.
- **Authorization (RBAC):** `admin` manages users and roles; `user` can only
  read, update (without changing `role`), and delete their own account.
  Ownership checks run before database lookups to avoid ID enumeration, and the
  last remaining `admin` cannot be demoted or deleted (`409 Conflict`).
- **Security hardening:** `helmet`, `x-powered-by` disabled, CORS allowlist
  (plus same-origin and requests without `Origin`), `10kb` JSON payload limit,
  configurable rate limiting on `/api` and `/api/auth`, fail-fast env
  validation, sanitized `500` responses, and a non-root `node:22-slim` Docker
  image.
- **API documentation:** Interactive OpenAPI 3.0 docs at `/api-docs` (with
  matching register/login examples) and Postman files under `docs/`.
- **Self-contained testing:** Unit and integration tests run against an
  in-memory MongoDB instance with enforced `85%` global coverage thresholds.

## Prerequisites

- **Node.js** `20+` (`22 LTS` used in Docker and CI)
- **MongoDB** instance (local or Atlas) for running the server
- **Docker** and **Docker Compose** (optional)

## Installation

1. Clone the repository and install dependencies:

      ```bash
      git clone https://github.com/ValentinoCarmonaS/API-CRUD.git
      cd API-CRUD
      npm install
      ```

2. Copy `.env.example` (which provides local sample values) to `.env` and fill
   in your values:

      ```bash
      cp .env.example .env
      ```

## Environment variables

| Variable               | Required                    | Default (in code)                                         | Description                                                                                                     |
| ---------------------- | --------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `PORT`                 | No                          | `3000`                                                    | HTTP listening port                                                                                             |
| `NODE_ENV`             | No                          | `development`                                             | `development`, `test`, or `production`                                                                          |
| `DB_URI`               | Yes (outside `test`)        | -                                                         | MongoDB connection string                                                                                       |
| `JWT_SECRET`           | Yes (`32+` chars in `prod`) | -                                                         | Secret key for signing/verifying HS256 JWTs                                                                     |
| `JWT_EXPIRES_IN`       | No                          | `1h`                                                      | JWT expiration duration                                                                                         |
| `CORS_ORIGIN`          | No                          | `""`                                                      | Comma-separated allowlist for cross-origin browser requests (same-origin and no-`Origin` requests stay allowed) |
| `APP_URL`              | No                          | `RENDER_EXTERNAL_URL` (omitted if unset)                  | Optional `http(s)` secondary server URL shown in Swagger alongside relative `/`                                 |
| `TRUST_PROXY`          | No                          | `1` in `production` or when `RENDER` is set, else `false` | Express `trust proxy` setting (`true`, `false`, or non-negative integer)                                        |
| `RATE_LIMIT_ENABLED`   | No                          | `true` (`false` in `test`)                                | Enables or disables rate limiting                                                                               |
| `RATE_LIMIT_WINDOW_MS` | No                          | `900000`                                                  | Rate limiting window in milliseconds (15 minutes)                                                               |
| `RATE_LIMIT_MAX`       | No                          | `100`                                                     | Max requests per window on `/api`                                                                               |
| `AUTH_RATE_LIMIT_MAX`  | No                          | `10`                                                      | Max requests per window on `/api/auth`                                                                          |
| `ADMIN_NAME`           | Only for `seed:admin`       | -                                                         | Initial admin display name (2-50 chars)                                                                         |
| `ADMIN_EMAIL`          | Only for `seed:admin`       | -                                                         | Initial admin email                                                                                             |
| `ADMIN_PASSWORD`       | Only for `seed:admin`       | -                                                         | Initial admin password (8-72 chars, letter and a number)                                                        |

## Running the API

- **Production mode:** `npm start`
- **Development mode (with reload):** `npm run dev`
- **Seed initial admin:** `npm run seed:admin` (idempotent by email; does not
  modify existing accounts)
- **Docker Compose:** `make build`, `make up`, and `make down`
  (`docker-compose.yml` also includes a commented optional `mongo:7` service
  using `mongodb://mongo:27017/api-crud`)

Available `Makefile` targets: `build`, `up`, `down`, `dev`, `test`,
`seed-admin`, `format`, `format-check`.

## Deployment (Render)

Configure `NODE_ENV=production`, `DB_URI`, and `JWT_SECRET` (`32+` characters),
plus optional `CORS_ORIGIN` for external browser clients. `TRUST_PROXY` defaults
to `1` when `NODE_ENV=production` or `RENDER` is set so same-origin CORS checks
resolve HTTPS behind Render's proxy. Swagger defaults to relative `/` and adds
`APP_URL` or `RENDER_EXTERNAL_URL` only when set to a valid `http(s)` URL.

## Testing, formatting, and CI

Run the full test suite (no external MongoDB or `.env` required):

```bash
npm test
npm run format:check
npm run format
```

`jest.config.js` enforces an `85%` global minimum across statements, branches,
functions, and lines (HTML report at `coverage/lcov-report/index.html`). Latest
verified run on `main` (`2026-12-21`): **10 suites**, **98 tests** passing
(`94.81%` statements, `87.59%` branches, `89.06%` functions, `95.19%` lines).

GitHub Actions **CI** (`.github/workflows/ci.yml`) runs `npm ci`,
`npm run format:check`, and `npm test` on Node 22, and uploads coverage to
Codecov when `CODECOV_TOKEN` is set.

## API endpoints

Success responses follow `{ success: true, message, data }`. Error responses
follow `{ success: false, message }` (with `errors: [{ field, message }]` on
`400`). User objects expose `id` and omit `_id` and `password`.

| Method   | Path                 | Access                      | Summary                                                                  | Status codes                             |
| -------- | -------------------- | --------------------------- | ------------------------------------------------------------------------ | ---------------------------------------- |
| `GET`    | `/health`            | Public                      | Service and database health status                                       | `200`, `503`                             |
| `GET`    | `/api-docs`          | Public                      | Interactive Swagger UI documentation                                     | `200`                                    |
| `POST`   | `/api/auth/register` | Public (rate-limited)       | Register a user (always assigns `role: "user"`)                          | `201`, `400`, `409`, `429`               |
| `POST`   | `/api/auth/login`    | Public (rate-limited)       | Authenticate and receive an HS256 JWT                                    | `200`, `400`, `401`, `429`               |
| `POST`   | `/api/users`         | Bearer JWT (`admin`)        | Create a user (`role` defaults to `user`)                                | `201`, `400`, `401`, `403`, `409`        |
| `GET`    | `/api/users`         | Bearer JWT (`admin`)        | List users (`?page=1&limit=10&role=user\|admin`)                         | `200`, `400`, `401`, `403`               |
| `GET`    | `/api/users/:id`     | Bearer JWT (`admin` / self) | Fetch a user by ID                                                       | `200`, `400`, `401`, `403`, `404`        |
| `PUT`    | `/api/users/:id`     | Bearer JWT (`admin` / self) | Replace `name`/`email`; `password`/`role` optional (`role` `admin`-only) | `200`, `400`, `401`, `403`, `404`, `409` |
| `PATCH`  | `/api/users/:id`     | Bearer JWT (`admin` / self) | Partially update at least one allowed field (`role` `admin`-only)        | `200`, `400`, `401`, `403`, `404`, `409` |
| `DELETE` | `/api/users/:id`     | Bearer JWT (`admin` / self) | Delete a user (cannot delete the last `admin`)                           | `200`, `400`, `401`, `403`, `404`, `409` |

`GET /api/users` validates `page >= 1`, `limit` between `1` and `100`, optional
`role`, and sorts by `{ createdAt: -1, _id: -1 }`. Swagger UI includes matching
`John Doe` examples on register/login; Postman files live in
[`docs/API-CRUD_TP.postman_collection.json`](docs/API-CRUD_TP.postman_collection.json)
and
[`docs/API-CRUD.postman_environment.json`](docs/API-CRUD.postman_environment.json).

## Project structure

```text
API-CRUD/
├── .agents/                          # Local agent rules and skills
├── .github/workflows/ci.yml          # GitHub Actions CI (Node 22)
├── docs/
│   ├── API-CRUD.postman_environment.json
│   ├── API-CRUD_TP.postman_collection.json
│   ├── Assignment.pdf
│   ├── Enunciado.md
│   └── auditoria-y-refactorizacion/
├── src/
│   ├── config/                       # Env validation and MongoDB connection
│   ├── controllers/                  # HTTP handlers and OpenAPI JSDoc
│   ├── middlewares/                  # Auth, RBAC, validation, rate limit, errors
│   ├── models/nosql/user.js          # Mongoose User schema and DTO transform
│   ├── routes/                       # Explicit Express routers
│   ├── tests/
│   │   ├── helpers/                  # In-memory MongoDB helper
│   │   ├── integration/              # HTTP integration suites
│   │   ├── unit/                     # Isolated unit suites
│   │   └── setup.js                  # Jest memory-db bootstrap
│   ├── utils/                        # AppError and seedAdmin CLI
│   ├── app.js                        # Express app factory
│   └── server.js                     # Fail-fast startup and graceful shutdown
├── swagger/swagger.js                # OpenAPI 3.0 builder and schemas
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

## License

[MIT](LICENSE)
