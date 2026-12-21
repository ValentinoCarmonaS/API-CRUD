# Plan de implementación: auditoría y refactorización integral de API-CRUD

- **Fecha**: 21/12/2026
- **Referencia**: [spec.md](spec.md)

## 1. Resumen y contexto técnico

El objetivo es ejecutar la refactorización integral definida en `spec.md`
manteniendo el stack actual para minimizar complejidad accidental y preservar la
compatibilidad del proyecto como API REST educativa y de portafolio.

- **Runtime**: Node.js 22 LTS (CommonJS).
- **Framework HTTP**: Express `^5.1.0`.
- **Base de datos y ODM**: MongoDB con Mongoose `^8.13.2`.
- **Validación y autenticación**: `express-validator` `^7.2.1`, `jsonwebtoken`
  `^9.0.2`, `bcrypt` `^5.1.1`.
- **Documentación OpenAPI**: `swagger-jsdoc` `^6.2.8`, `swagger-ui-express`
  `^5.0.1`.
- **Testing**: Jest `^29.7.0`, Supertest `^7.1.0`.
- **Dependencias nuevas de producción**: `helmet`, `express-rate-limit`.
- **Dependencias nuevas de desarrollo**: `mongodb-memory-server`, `cross-env`.

## 2. Decisiones de arquitectura y trade-offs

| Decisión                                                                                                      | Justificación                                                                                                                                                                                               | Alternativas descartadas                                                                                                                |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Separar `src/app.js` (factory pura `createApp()` + `app`) de `src/server.js` (bootstrap y graceful shutdown). | Elimina efectos secundarios al importar la app en tests, evita doble conexión a MongoDB y garantiza apagado ordenado en contenedores.                                                                       | Mantener `app.listen()` y `dbConnect()` dentro de `src/app.js` con condicionales por `NODE_ENV`.                                        |
| Usar `findById()` + asignación de campos permitidos + `user.save()` en lugar de `findByIdAndUpdate()`.        | Garantiza que el hook `pre('save')` hashee contraseñas actualizadas y que se ejecuten las validaciones del schema sobre el documento real.                                                                  | Replicar lógica manual de `bcrypt.hash` en un hook `pre('findOneAndUpdate')` (propenso a omisiones y divergencias).                     |
| Normalizar emails exclusivamente con `trim` + `toLowerCase` en todas las capas.                               | Evita que `normalizeEmail()` elimine puntos o `+tag` en registro/actualización rompiendo el login con el email original del usuario.                                                                        | Aplicar `normalizeEmail()` también en login (sigue alterando el dato real del usuario y sorprende con reglas específicas de proveedor). |
| Consultar el usuario en MongoDB dentro del middleware `authenticate`.                                         | Detecta de inmediato usuarios eliminados y cambios de rol sin esperar a la expiración del JWT. Trade-off: una consulta indexada por PK en cada request autenticada, aceptable para el alcance del servicio. | Confiar únicamente en el payload del JWT (permite que usuarios borrados o degradados mantengan privilegios hasta 1 hora).               |
| Evaluar `authorizeAdminOrSelf` antes de consultar el usuario objetivo en la base de datos.                    | Impide enumerar si un ID ajeno existe o no para usuarios con rol `user` (siempre devuelve `403`).                                                                                                           | Buscar primero el recurso y responder `404` antes de chequear permisos (filtra existencia de IDs).                                      |
| Usar `mongodb-memory-server` en `src/tests/setup.js` junto con tests unitarios puros.                         | Permite correr `npm test` de forma determinista y aislada sin Atlas, sin `.env` ni `dropDatabase()` sobre bases externas.                                                                                   | Levantar MongoDB en Docker para tests o depender de secretos de Atlas en CI.                                                            |
| Usar `node:22-slim` con `USER node` en `Dockerfile`.                                                          | Evita problemas de compilación nativa de `bcrypt` en `alpine` y elimina el uso de Node 16 EOL y ejecución como `root`.                                                                                      | `node:22-alpine` (requiere build tools adicionales para módulos nativos y aumenta la superficie de error).                              |
| Registrar routers explícitamente en `src/routes/index.js`.                                                    | Hace explícitas las rutas cargadas, evita errores con archivos no-router y mejora la trazabilidad.                                                                                                          | `fs.readdirSync` dinámico actual.                                                                                                       |
| Controlar `rate limiting` mediante `RATE_LIMIT_ENABLED`.                                                      | Permite desactivarlo en la suite general de integración para evitar falsos `429` entre tests y activarlo explícitamente en el test dedicado de rate limiting.                                               | Compartir un contador global en memoria durante toda la suite (frágil ante nuevos tests).                                               |

## 3. Modelo de datos e invariantes

Entidad `User` en `src/models/nosql/user.js`:

- `name`: `String`, `required: true`, `trim: true`, `minlength: 2`,
  `maxlength: 50`.
- `email`: `String`, `required: true`, `unique: true`, `lowercase: true`,
  `trim: true`.
- `password`: `String`, `required: true`, `select: false` (los métodos de login
  deben pedir `.select('+password')` explícitamente). La política de contraseña
  (8 a 72 caracteres, al menos una letra y un número) se valida antes de hashear
  para no evaluar la regla contra el hash `bcrypt`.
- `role`: `String`, `enum: ['user', 'admin']`, `default: 'user'`.
- Opciones del esquema: `timestamps: true`, `versionKey: false`.
- Transformación compartida `serializeUser` aplicada en `toJSON` y `toObject`:
     - Retorna exclusivamente
       `{ id: doc._id.toString(), name, email, role, createdAt, updatedAt }`.
     - Elimina siempre `_id` y `password`.
- Hook `pre('save')`: si `this.isModified('password')`, reemplaza
  `this.password` por `await bcrypt.hash(this.password, 10)`.
- Método de instancia `comparePassword(candidatePassword)`: invoca
  `bcrypt.compare(candidatePassword, this.password)`.

Invariantes de negocio garantizadas en controladores:

- `POST /api/auth/register` asigna siempre `role: 'user'`.
- En `PUT` y `PATCH /api/users/:id`, un usuario con rol `user` no puede enviar
  la propiedad `role` (`403`).
- Antes de degradar (`role: 'user'`) o eliminar a un usuario cuyo rol actual es
  `'admin'`, se verifica `countDocuments({ role: 'admin' }) > 1`; en caso
  contrario se lanza
  `AppError(409, 'Cannot remove or demote the last admin user')`.

## 4. Contratos de interfaz

### 4.1 Envelopes JSON

Éxito estándar:

```json
{
	"success": true,
	"message": "Operation completed successfully",
	"data": {}
}
```

Error estándar:

```json
{
	"success": false,
	"message": "Error description"
}
```

Error de validación (`400`):

```json
{
	"success": false,
	"message": "Validation failed",
	"errors": [
		{
			"field": "email",
			"message": "Invalid email format"
		}
	]
}
```

### 4.2 Endpoints HTTP

| Método y ruta             | Auth / RBAC     | Payload o query                                                   | Respuesta exitosa                                                           | Errores                                  |
| ------------------------- | --------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------- |
| `GET /health`             | Público         | —                                                                 | `200` `{ data: { status: 'ok', database: 'connected' } }`                   | `503` (DB desconectada)                  |
| `POST /api/auth/register` | Público         | `{ name, email, password }`                                       | `201` `{ data: { token, user } }`                                           | `400`, `409`, `429`, `500`               |
| `POST /api/auth/login`    | Público         | `{ email, password }`                                             | `200` `{ data: { token, user } }`                                           | `400`, `401`, `429`, `500`               |
| `POST /api/users`         | `admin`         | `{ name, email, password, role? }`                                | `201` `{ data: { user } }`                                                  | `400`, `401`, `403`, `409`, `500`        |
| `GET /api/users`          | `admin`         | Query: `page=1`, `limit=10` (1-100), `role?` (`user`\|`admin`)    | `200` `{ data: { users, pagination: { page, limit, total, totalPages } } }` | `400`, `401`, `403`, `500`               |
| `GET /api/users/:id`      | `admin` o dueño | Param: `id` (ObjectId)                                            | `200` `{ data: { user } }`                                                  | `400`, `401`, `403`, `404`, `500`        |
| `PUT /api/users/:id`      | `admin` o dueño | `{ name, email, password?, role? }` (`name` y `email` requeridos) | `200` `{ data: { user } }`                                                  | `400`, `401`, `403`, `404`, `409`, `500` |
| `PATCH /api/users/:id`    | `admin` o dueño | Mínimo 1 de `{ name, email, password, role }`                     | `200` `{ data: { user } }`                                                  | `400`, `401`, `403`, `404`, `409`, `500` |
| `DELETE /api/users/:id`   | `admin` o dueño | Param: `id` (ObjectId)                                            | `200` `{ data: { user } }`                                                  | `400`, `401`, `403`, `404`, `409`, `500` |

### 4.3 Variables de entorno

| Variable               | Requerida                        | Default                             | Uso                                                     |
| ---------------------- | -------------------------------- | ----------------------------------- | ------------------------------------------------------- |
| `PORT`                 | No                               | `3000`                              | Puerto HTTP del servidor.                               |
| `NODE_ENV`             | No                               | `development`                       | Entorno (`development`, `test`, `production`).          |
| `DB_URI`               | Sí fuera de `test`               | —                                   | URI de conexión a MongoDB.                              |
| `JWT_SECRET`           | Sí (>= 32 chars en `production`) | —                                   | Secreto de firma/verificación HS256.                    |
| `JWT_EXPIRES_IN`       | No                               | `1h`                                | Tiempo de expiración del token JWT.                     |
| `CORS_ORIGIN`          | No                               | `""`                                | Allowlist de orígenes permitidos separados por comas.   |
| `APP_URL`              | No                               | `http://localhost:<PORT>`           | URL base expuesta en documentación OpenAPI/Swagger.     |
| `RATE_LIMIT_ENABLED`   | No                               | `true` (`false` en tests generales) | Habilita o deshabilita `express-rate-limit`.            |
| `RATE_LIMIT_WINDOW_MS` | No                               | `900000`                            | Ventana de rate limiting (15 min).                      |
| `RATE_LIMIT_MAX`       | No                               | `100`                               | Máximo de requests en `/api` por ventana.               |
| `AUTH_RATE_LIMIT_MAX`  | No                               | `10`                                | Máximo de requests en `/api/auth` por ventana.          |
| `ADMIN_NAME`           | Solo en `seed:admin`             | —                                   | Nombre del administrador inicial.                       |
| `ADMIN_EMAIL`          | Solo en `seed:admin`             | —                                   | Email del administrador inicial.                        |
| `ADMIN_PASSWORD`       | Solo en `seed:admin`             | —                                   | Contraseña del administrador inicial (cumple política). |

### 4.4 Contrato CLI de seed

Comando: `npm run seed:admin`. Carga y valida `DB_URI`, `ADMIN_NAME`,
`ADMIN_EMAIL` y `ADMIN_PASSWORD`, conecta a MongoDB, verifica existencia por
email normalizado, crea el administrador con `role: 'admin'` si no existe (sin
doble hash) y cierra la conexión en `finally`. Exporta `seedAdmin(config)` para
pruebas unitarias.

## 5. Arquitectura de seguridad (mapeo OWASP API Top 10)

- **API1 — BOLA**: `authorizeAdminOrSelf` ejecutado antes de leer la base de
  datos en `/api/users/:id`.
- **API2 — Broken Authentication**: `jwt.verify` con `algorithms: ['HS256']`,
  verificación de existencia de usuario en DB, política de contraseña de 8-72
  caracteres con letra y número, mensaje genérico en login y validación
  fail-fast de `JWT_SECRET`.
- **API3 — BOPLA / Mass Assignment**: allowlist explícita de campos en todos los
  controladores, bloqueo de `role` para usuarios no-admin (`403`),
  `role: 'user'` forzado en registro y `select: false` + `toJSON` para excluir
  `password` y `_id`.
- **API4 — Unrestricted Resource Consumption**:
  `express.json({ limit: '10kb' })`, `express-rate-limit` general y estricto en
  `/api/auth`, paginación obligatoria en `GET /api/users` con tope
  `limit <= 100`.
- **API5 — BFLA**: `authorizeRoles('admin')` en `POST /api/users` y
  `GET /api/users`; protección del último `admin` ante degradación o
  eliminación.
- **API8 — Security Misconfiguration**: `helmet()`,
  `app.disable('x-powered-by')`, CORS estricto por allowlist, ocultamiento de
  detalles internos en producción, Docker con `node:22-slim`, usuario no-root y
  `.dockerignore`.
- **Inyección NoSQL**: validación `.isString()` previa en todos los campos de
  entrada (incluyendo `login`).

## 6. Estructura objetivo y mapa de cambios

- **Crear**:
     - `src/config/env.js`
     - `src/server.js`
     - `src/utils/appError.js`
     - `src/middlewares/errorHandler.js`
     - `src/middlewares/rateLimiter.js`
     - `.dockerignore`
     - `src/tests/unit/env.test.js`
     - `src/tests/unit/userModel.test.js`
     - `src/tests/unit/authMiddleware.test.js`
     - `src/tests/unit/errorHandler.test.js`
     - `src/tests/unit/seedAdmin.test.js`
     - `src/tests/integration/app.test.js`
     - `src/tests/integration/auth.test.js`
     - `src/tests/integration/users.test.js`
- **Modificar**:
     - `package.json`, `jest.config.js`, `.env.example`, `Dockerfile`,
       `docker-compose.yml`, `Makefile`, `.github/workflows/ci.yml`
     - `src/config/mongo.js`, `src/models/nosql/user.js`,
       `src/middlewares/auth.js`, `src/middlewares/validateUser.js`,
       `src/controllers/auth.js`, `src/controllers/users.js`,
       `src/routes/index.js`, `src/routes/auth.js`, `src/routes/users.js`,
       `src/app.js`, `src/utils/seedAdmin.js`
     - `src/tests/setup.js`
     - `swagger/swagger.js`, `README.md`,
       `docs/API-CRUD_TP.postman_collection.json`,
       `docs/API-CRUD.postman_environment.json`
- **Eliminar**:
     - `src/utils/handlePassword.js`
     - `docs/doc_actualizaciones.txt`
     - Tests legacy en la raíz de `src/tests/` (`app.test.js`, `auth.test.js`,
       `users.test.js`) al ser reemplazados por `src/tests/integration/`.

## 7. Estrategia de pruebas y verificación

- **Unitarias (`src/tests/unit/`)**:
     - `env.test.js`: validación fail-fast, longitud mínima de `JWT_SECRET` en
       producción, defaults y parsing de `CORS_ORIGIN`.
     - `userModel.test.js`: hash en `save`, `comparePassword`, exclusión de
       `password` en consultas por defecto, transformación `toJSON` (sin `_id`
       ni `password`), normalización de email.
     - `authMiddleware.test.js`: token ausente, formato inválido, malformado,
       expirado (`-1s`), secreto incorrecto, algoritmo inválido, usuario
       eliminado en DB, cambio de rol en vivo, `authorizeRoles`,
       `authorizeAdminOrSelf`.
     - `errorHandler.test.js`: `AppError`, `SyntaxError`, `ValidationError`,
       `CastError`, código `11000`, ocultamiento de mensaje en `production`.
     - `seedAdmin.test.js`: validación de parámetros, creación inicial sin doble
       hash, idempotencia y login posterior.
- **Integración (`src/tests/integration/`)**:
     - `app.test.js`: `GET /health` (`200` y `503`), `404`, cabeceras `helmet`,
       JSON malformado (`400`), payload > `10kb` (`413`), rate limiting (`429`),
       allowlist CORS.
     - `auth.test.js`: registro (sin `password`/`_id`, rol forzado a `user`),
       email duplicado (`409`), política de contraseña (límites 7, 8, 72, 73,
       sin letra, sin número), normalización de email en registro y login
       (incluyendo puntos y `+tag`), rechazo de operadores NoSQL (`400`),
       credenciales inválidas (`401`).
     - `users.test.js`: CRUD completo como `admin` y como `user` sin
       acoplamiento de fixtures, `403` en BOLA/BFLA y envío de `role` por
       `user`, `PUT` exigiendo `name`/`email`, `PATCH` rechazando `{}`/`400`,
       actualización de `password` verificando re-hash y login, actualización
       con email propio (`200`) vs ajeno (`409`), error `E11000` (`409`),
       protección de degradación/eliminación del último `admin` (`409`),
       paginación y filtro por `role`, verificación transversal de ausencia de
       `password` y `_id`.
- **Umbral de cobertura (`jest.config.js`)**: `85%` global en `branches`,
  `functions`, `lines` y `statements`, quitando `/src/config/` de
  `coveragePathIgnorePatterns`.
- **Comandos de verificación**:
     - `npm test`
     - `npx prettier --check "**/*.{js,json,md}"`
     - `npm run seed:admin` (verificado vía test unitario y prueba con DB en
       memoria/configurada)

## 8. Riesgos y notas de compatibilidad

- **Breaking changes en contrato HTTP**: los clientes que consumían `data.user`
  como `user`, `users` en la raíz o `_id` deberán actualizarse al envelope
  `{ success, message, data }` con `id`.
- **Breaking changes en variables de entorno**: `URI`, `URI_TEST`,
  `DB_URI_TEST`, `MONGODB_URI` y `DEPLOYMENT_URL` se reemplazan por `DB_URI`,
  `CORS_ORIGIN` y `APP_URL`.
- **CI/CD**: el workflow `.github/workflows/ci.yml` dejará de requerir los
  secretos `DB_URI_TEST` y `DB_URI` para correr tests, reduciendo riesgo de
  exposición de credenciales en pull requests.
