# Tareas de implementación: auditoría y refactorización integral de API-CRUD

- **Fecha**: 21/12/2026
- **Referencia**: [spec.md](spec.md) y [plan.md](plan.md)
- **Nota de orden**: lista reordenada en secuencia topológica estricta
  (`T001`–`T043`) para ejecutar una tarea por vez, manteniendo la suite
  consistente en cada paso.

## Fase 1: setup y limpieza inicial

- [x] T001 Instalar dependencias de producción (`helmet`, `express-rate-limit`)
      y desarrollo (`mongodb-memory-server`, `cross-env`) actualizando
      `package.json` y `package-lock.json`
- [x] T002 Actualizar metadatos, licencia `MIT`, `"main": "src/server.js"`,
      `"engines"` y scripts multiplataforma (`start`, `dev`, `test`,
      `seed:admin`, `format`, `format:check`) en `package.json`
- [x] T003 [P] Actualizar variables de entorno unificadas en `.env.example`
- [x] T004 [P] Actualizar `jest.config.js` con umbral global `85%`, eliminar
      exclusión de `/src/config/` y limpiar importación sin uso de `jest`
- [x] T005 [P] Eliminar archivos muertos `src/utils/handlePassword.js` y
      `docs/doc_actualizaciones.txt`

## Fase 2: infraestructura fundacional

- [x] T006 Crear módulo de carga y validación fail-fast de entorno en
      `src/config/env.js`
- [x] T007 [P] Refactorizar conexión/desconexión sin silenciar errores en
      `src/config/mongo.js`
- [x] T008 [P] Crear clase de error operacional en `src/utils/appError.js`
- [x] T009 [P] Crear manejador centralizado de errores y 404 en
      `src/middlewares/errorHandler.js`
- [x] T010 Refactorizar esquema `User` con `select: false`, longitudes,
      normalización `trim` + `lowercase`, hook `pre('save')` y serialización
      `toJSON`/`toObject` en `src/models/nosql/user.js`
- [x] T011 [P] Crear limitadores general (`/api`) y estricto (`/api/auth`)
      configurables por entorno en `src/middlewares/rateLimiter.js`
- [x] T012 [P] Reemplazar carga dinámica `fs.readdirSync` por registro explícito
      de routers `/auth` y `/users` en `src/routes/index.js`
- [x] T013 Refactorizar `src/app.js` como factory pura (`createApp` + `app`) con
      `helmet`, `x-powered-by` deshabilitado, CORS allowlist, límite JSON
      `10kb`, `GET /health`, rate limiters, rutas, `404` y `errorHandler`
- [x] T014 Refactorizar `src/tests/setup.js` con `mongodb-memory-server` y
      eliminar suites legacy (`src/tests/app.test.js`, `src/tests/auth.test.js`,
      `src/tests/users.test.js`)
- [x] T015 [P] Escribir tests unitarios de configuración y entorno en
      `src/tests/unit/env.test.js`
- [x] T016 [P] Escribir tests unitarios del modelo `User` en
      `src/tests/unit/userModel.test.js`
- [x] T017 [P] Escribir tests unitarios del manejador de errores en
      `src/tests/unit/errorHandler.test.js`

## Fase 3: US1 — Autenticación segura y protección de credenciales

**Criterio de prueba independiente**: registro, login y autenticación con JWT
funcionan sin exponer `password` ni `_id`, normalizan emails de forma idéntica,
rechazan operadores NoSQL y verifican existencia del usuario en DB.

- [x] T018 [US1] Implementar validadores estrictos con `.isString()`, política
      de contraseña (8-72 caracteres, letra y número) y normalización `trim` +
      `toLowerCase` para registro y login en `src/middlewares/validateUser.js`
- [x] T019 [US1] Refactorizar `authenticate` en `src/middlewares/auth.js` para
      verificar JWT con algoritmo `HS256`, comprobar existencia del usuario en
      DB y adjuntar `req.user` con rol vigente
- [x] T020 [US1] Refactorizar `registerUser` y `loginUser` en
      `src/controllers/auth.js` con allowlist explícita, `role: 'user'` forzado,
      `.select('+password')`, sin consulta duplicada y sin `password` ni `_id`
      en respuesta
- [x] T021 [US1] Conectar validadores en orden correcto y eliminar
      `express.json()` redundante en `src/routes/auth.js`
- [x] T022 [P] [US1] Escribir tests unitarios de `authenticate` en
      `src/tests/unit/authMiddleware.test.js`
- [x] T023 [US1] Crear tests de integración de registro, login, normalización
      Gmail, política de contraseña, `409` y rechazo de NoSQL injection en
      `src/tests/integration/auth.test.js`

## Fase 4: US2 — Control de acceso basado en roles (RBAC) y propiedad del recurso

**Criterio de prueba independiente**: `admin` gestiona todos los usuarios y
roles; `user` solo accede a su propio perfil sin modificar `role`; no es posible
enumerar IDs ajenos ni degradar/eliminar al último `admin`.

- [x] T024 [US2] Implementar `authorizeRoles` y `authorizeAdminOrSelf` (evaluado
      antes de consultar DB) en `src/middlewares/auth.js`
- [x] T025 [P] [US2] Ampliar `src/tests/unit/authMiddleware.test.js` cubriendo
      `authorizeRoles` y `authorizeAdminOrSelf`

## Fase 5: US3 — Contrato REST consistente, CRUD completo y paginación

**Criterio de prueba independiente**: todos los endpoints responden con el
envelope unificado y campo `id`, distinguen `PUT` (reemplazo) de `PATCH`
(parcial), re-hashean contraseñas al actualizar, protegen al último `admin` y
paginan/filtran `GET /api/users`.

- [x] T026 [US3] Completar validadores `validateUserId`, `validateCreateUser`,
      `validatePutUser`, `validatePatchUser` y `validateListUsersQuery` en
      `src/middlewares/validateUser.js`
- [x] T027 [US3] Refactorizar `createUser`, `readUsers`, `readUser`,
      `updateUser` (vía `findById` + `save()`, bloqueo de `role` por `user`,
      protección de último `admin`) y `deleteUser` en `src/controllers/users.js`
- [x] T028 [US3] Aplicar RBAC, validadores y ruta `PATCH /:id` junto a
      `PUT /:id` en `src/routes/users.js`
- [x] T029 [US3] Crear tests de integración CRUD, RBAC, BOLA/BFLA, escalada de
      rol, `PUT` vs `PATCH`, re-hash de contraseña, email propio vs ajeno,
      `E11000`, último `admin`, paginación, filtros y ausencia de
      `password`/`_id` en `src/tests/integration/users.test.js`

## Fase 6: US4 — Hardening HTTP, resiliencia operativa y seed administrativo

**Criterio de prueba independiente**: arranque fail-fast, graceful shutdown,
`seedAdmin` idempotente, cabeceras `helmet`, CORS por allowlist, límite `10kb`,
`429` en rate limiting y `/health` (`200`/`503`) verificados.

- [x] T030 [US4] Crear punto de entrada `src/server.js` con validación
      fail-fast, `await dbConnect()`, arranque HTTP y graceful shutdown ante
      `SIGTERM`/`SIGINT`
- [x] T031 [P] [US4] Reactivar y corregir `src/utils/seedAdmin.js` leyendo
      credenciales desde entorno, idempotente, sin doble hash y exportando
      `seedAdmin`
- [x] T032 [P] [US4] Escribir tests unitarios de `seedAdmin`, `mongo` y `server`
      en `src/tests/unit/seedAdmin.test.js`, `src/tests/unit/mongo.test.js` y
      `src/tests/unit/server.test.js`
- [x] T033 [US4] Crear tests de integración para `/health` (`200`/`503`), `404`,
      `helmet`, JSON inválido (`400`), payload > `10kb` (`413`), rate limiting
      (`429`) y CORS en `src/tests/integration/app.test.js`

## Fase 7: US5 — Infraestructura Docker, CI y documentación alineada

**Criterio de prueba independiente**: Docker utiliza `node:22-slim` non-root con
`.dockerignore`, CI ejecuta tests y formato en Node 22 sin Atlas, y Swagger,
`README.md` y Postman reflejan fielmente el contrato final en inglés.

- [x] T034 [P] [US5] Actualizar `Dockerfile` a `node:22-slim`,
      `npm ci --omit=dev` y `USER node`, y crear `.dockerignore`
- [x] T035 [P] [US5] Actualizar `docker-compose.yml` y `Makefile` alineados con
      las nuevas variables de entorno y comandos
- [x] T036 [P] [US5] Actualizar `.github/workflows/ci.yml` para ejecutar
      `npm ci`, `npm run format:check` y `npm test` en Node 22 sin secretos de
      Atlas
- [x] T037 [P] [US5] Actualizar esquemas OpenAPI, `APP_URL`, licencia `MIT` y
      `bearerAuth` en `swagger/swagger.js`, y sincronizar anotaciones JSDoc en
      `src/controllers/auth.js` y `src/controllers/users.js`
- [x] T038 [P] [US5] Actualizar `README.md` en inglés eliminando el enlace roto
      a `docs/api-spec.md`, documentando RBAC, variables de entorno,
      `seed:admin`, paginación y pruebas en memoria
- [x] T039 [P] [US5] Actualizar colección y entorno Postman en
      `docs/API-CRUD_TP.postman_collection.json` y
      `docs/API-CRUD.postman_environment.json` al contrato unificado con
      autenticación JWT

## Fase 8: polish, verificación final y pull request

- [x] T040 Formatear repositorio con `npm run format` y verificar
      `npm run format:check`
- [x] T041 Ejecutar `npm test` completo confirmando 0 fallos, 0 handles abiertos
      y cobertura global >= 85% incluyendo `src/config/`
- [x] T042 Ejecutar revisión de consistencia cruzada contra `FR-001`–`FR-025` y
      `SC-001`–`SC-008` de `docs/auditoria-y-refactorizacion/spec.md`
- [x] T043 Cerrar checklist, hacer push de `refactor/audit-and-hardening` y
      abrir Pull Request hacia `main`

## Grafo de dependencias

```text
Fase 1 (T001–T005)
  └── Fase 2 (T006–T017)
        └── Fase 3: US1 (T018–T023)
              └── Fase 4: US2 (T024–T025)
                    └── Fase 5: US3 (T026–T029)
                          └── Fase 6: US4 (T030–T033)
                                └── Fase 7: US5 (T034–T039)
                                      └── Fase 8 (T040–T043)
```
