# API CRUD

![Build Status](https://github.com/ValentinoCarmonaS/API-CRUD/actions/workflows/ci.yml/badge.svg)
[![Codecov](https://codecov.io/gh/ValentinoCarmonaS/API-CRUD/branch/main/graph/badge.svg)](https://codecov.io/gh/ValentinoCarmonaS/API-CRUD)

A **RESTful User Management API** built with **Node.js**, **Express 5**, and
**MongoDB**, featuring **JWT authentication (HS256)**, **RBAC + ownership
authorization**, strict input validation, HTTP security hardening, and
self-contained **Jest + Supertest** testing with `mongodb-memory-server`.

## Features

- **User CRUD**: Create, list (paginated & filtered), read, replace (`PUT`),
  partially update (`PATCH`), and delete users.
- **Authentication**: Register and login endpoints with `bcrypt` hashing,
  uniform email normalization (`trim` + `lowercase`), and `HS256` JWTs verified
  against the database on every request.
- **Authorization (RBAC)**:
     - `admin` can create, list, read, update, change roles, and delete users.
     - `user` can only read, update (without changing `role`), and delete their
       own account.
     - The last remaining `admin` cannot be demoted or deleted (`409 Conflict`).
- **Security hardening**: `helmet`, strict CORS allowlist, `10kb` JSON payload
  limit, configurable rate limiting (general and auth-strict), fail-fast
  environment validation, sanitized production errors, and non-root Node 22
  Docker image.
- **API documentation**: Interactive OpenAPI 3.0 docs at `/api-docs` and updated
  Postman collection under `docs/`.
- **Self-contained testing**: Unit and integration suites run against an
  in-memory MongoDB instance with enforced 85%+ global coverage thresholds.

## Prerequisites

- **Node.js** 20+ (22 LTS recommended)
- **MongoDB** instance (local or Atlas) for running the server
- **Docker** and **Docker Compose** (optional)

## Installation

1. Clone the repository:

      ```bash
      git clone https://github.com/ValentinoCarmonaS/API-CRUD.git
      cd API-CRUD
      ```

2. Install dependencies:

      ```bash
      npm install
      ```

3. Copy `.env.example` to `.env` and fill in your values:

      ```bash
      cp .env.example .env
      ```

## Environment variables

| Variable               | Required                  | Default                                           | Description                                                                      |
| ---------------------- | ------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| `PORT`                 | No                        | `3000`                                            | HTTP listening port                                                              |
| `NODE_ENV`             | No                        | `development`                                     | `development`, `test`, or `production`                                           |
| `DB_URI`               | Yes (outside `test`)      | -                                                 | MongoDB connection string                                                        |
| `JWT_SECRET`           | Yes (32+ chars in `prod`) | -                                                 | Secret key for signing/verifying HS256 JWTs                                      |
| `JWT_EXPIRES_IN`       | No                        | `1h`                                              | JWT expiration duration                                                          |
| `CORS_ORIGIN`          | No                        | `""`                                              | Comma-separated allowlist of allowed origins                                     |
| `APP_URL`              | No                        | `RENDER_EXTERNAL_URL` / `http://localhost:<PORT>` | Optional secondary server URL shown in OpenAPI/Swagger (default is relative `/`) |
| `TRUST_PROXY`          | No                        | `1` in `production` / Render, else `false`        | Express `trust proxy` setting for reverse proxies (e.g. Render)                  |
| `RATE_LIMIT_ENABLED`   | No                        | `true` (`false` in `test`)                        | Enables or disables rate limiting                                                |
| `RATE_LIMIT_WINDOW_MS` | No                        | `900000`                                          | Rate limiting window in milliseconds (15 minutes)                                |
| `RATE_LIMIT_MAX`       | No                        | `100`                                             | Max requests per window on `/api`                                                |
| `AUTH_RATE_LIMIT_MAX`  | No                        | `10`                                              | Max requests per window on `/api/auth`                                           |
| `ADMIN_NAME`           | Only for `seed:admin`     | -                                                 | Initial admin display name (2-50 chars)                                          |
| `ADMIN_EMAIL`          | Only for `seed:admin`     | -                                                 | Initial admin email                                                              |
| `ADMIN_PASSWORD`       | Only for `seed:admin`     | -                                                 | Initial admin password (8-72 chars, letter and a number)                         |

## Running the API

- **Production mode**:

     ```bash
     npm start
     ```

- **Development mode (with reload)**:

     ```bash
     npm run dev
     ```

- **Seed the initial admin account (idempotent)**:

     ```bash
     npm run seed:admin
     ```

- **With Docker**:

     ```bash
     make build
     make up
     ```

     Stop containers with `make down`.

## Testing and formatting

Run the full unit and integration suite (no external MongoDB or `.env`
required):

```bash
npm test
```

Check and apply formatting:

```bash
npm run format:check
npm run format
```

Coverage reports are generated in `coverage/lcov-report/index.html`.

## API endpoints

All success responses follow `{ success: true, message, data }`. Error responses
follow `{ success: false, message }` (with `errors: [{ field, message }]` on
`400` validation failures). User objects always expose `id` and omit `_id` and
`password`.

- **System**:
     - `GET /health`: Service and database health status (`200` or `503`).
     - `GET /api-docs`: Interactive Swagger UI documentation.
- **Authentication** (public, rate-limited):
     - `POST /api/auth/register`: Register a new user (always assigned
       `role: "user"`).
     - `POST /api/auth/login`: Authenticate and receive a JWT.
- **Users** (Bearer JWT required):
     - `POST /api/users`: Create a user (`admin` only).
     - `GET /api/users`: List users with `?page=1&limit=10&role=user|admin`
       (`admin` only).
     - `GET /api/users/:id`: Fetch a user (`admin` or account owner).
     - `PUT /api/users/:id`: Replace `name` and `email`; `password`/`role`
       optional (`admin` or owner; `role` is `admin`-only).
     - `PATCH /api/users/:id`: Partially update at least one allowed field
       (`admin` or owner; `role` is `admin`-only).
     - `DELETE /api/users/:id`: Delete a user (`admin` or owner; cannot delete
       the last `admin`).

## Project structure

```text
API-CRUD/
├── docs/
│   ├── API-CRUD.postman_environment.json
│   ├── API-CRUD_TP.postman_collection.json
│   └── auditoria-y-refactorizacion/
├── src/
│   ├── config/          # Environment validation and MongoDB connection
│   ├── controllers/     # HTTP handlers and OpenAPI annotations
│   ├── middlewares/     # Auth, RBAC, validation, rate limiting, error handling
│   ├── models/          # Mongoose schemas and serialization rules
│   ├── routes/          # Explicit Express routers
│   ├── tests/
│   │   ├── helpers/     # In-memory MongoDB test helper
│   │   ├── integration/ # End-to-end HTTP integration tests
│   │   └── unit/        # Isolated unit tests
│   ├── utils/           # AppError and seedAdmin CLI
│   ├── app.js           # Pure Express app factory
│   └── server.js        # Fail-fast bootstrap and graceful shutdown
├── swagger/
│   └── swagger.js       # OpenAPI 3.0 configuration
├── .dockerignore
├── .env.example
├── docker-compose.yml
├── Dockerfile
├── jest.config.js
├── Makefile
└── package.json
```

## License

[MIT](LICENSE)
