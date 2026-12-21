# Especificación técnica: auditoría y refactorización integral de API-CRUD

- **Fecha**: 21/12/2026
- **Estado**: aprobada en entrevista, lista para implementación
- **Alcance**: remediación integral de seguridad, lógica de negocio, contrato
  REST, suite de pruebas, infraestructura y documentación de `API-CRUD`

## 1. Resumen de hallazgos de la auditoría

La inspección completa del repositorio identificó defectos confirmados en cuatro
ejes: seguridad, lógica de negocio, pruebas e inconsistencias entre código,
configuración y documentación.

| Categoría      | Hallazgo confirmado                                                                                                                                                                                                   | Ubicación                                                                                                               | Severidad |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------- |
| Seguridad      | Contraseña en texto plano expuesta en respuestas de login y registro.                                                                                                                                                 | `src/controllers/auth.js`                                                                                               | Crítica   |
| Seguridad      | Hash `bcrypt` expuesto en respuestas de actualización y eliminación; ausencia de `select: false` y transformación `toJSON`.                                                                                           | `src/controllers/users.js`, `src/models/nosql/user.js`                                                                  | Crítica   |
| Seguridad      | `findByIdAndUpdate` omite el hook `pre('save')` y almacena la nueva contraseña en texto plano.                                                                                                                        | `src/controllers/users.js`                                                                                              | Crítica   |
| Seguridad      | Control de acceso roto (BOLA/BFLA) y escalada de privilegios por mass assignment (`req.body` directo en create/update sin validar `role` ni propiedad).                                                               | `src/routes/users.js`, `src/controllers/users.js`                                                                       | Crítica   |
| Seguridad      | `POST /api/auth/login` carece de validación de entrada, permitiendo operadores NoSQL (`{ "$ne": "" }`) y fallos 500 en `bcrypt.compare`.                                                                              | `src/routes/auth.js`, `src/controllers/auth.js`                                                                         | Alta      |
| Seguridad      | Ausencia de `helmet`, `rate limiting`, límite de tamaño en `express.json()`, validación fail-fast de variables de entorno, restricción de `algorithms` en `jwt.verify` y ocultamiento de `err.message` en producción. | `src/app.js`, `src/middlewares/auth.js`                                                                                 | Alta      |
| Seguridad      | CORS configurado con `process.env.DEPLOYMENT_URL` no documentada ni declarada en CI ni `.env.example`.                                                                                                                | `src/app.js`, `.env.example`, `.github/workflows/ci.yml`                                                                | Alta      |
| Seguridad      | Imagen Docker basada en `node:16-slim` (EOL), ejecutada como `root` y sin `.dockerignore`.                                                                                                                            | `Dockerfile`                                                                                                            | Alta      |
| Lógica         | Desfase de normalización de email: `normalizeEmail()` en validadores altera puntos o `+tag` en Gmail mientras `loginUser` busca el email sin normalizar.                                                              | `src/middlewares/validateUser.js`, `src/controllers/auth.js`                                                            | Alta      |
| Lógica         | Orden invertido de middlewares (`validateUserInfo` antes que `validateUserCreation`), `PUT` acepta body vacío `{}` y `notEmpty()` acepta espacios en blanco.                                                          | `src/routes/auth.js`, `src/routes/users.js`, `src/middlewares/validateUser.js`                                          | Media     |
| Lógica         | Consulta duplicada sin uso (`existingUser`) en `registerUser`.                                                                                                                                                        | `src/controllers/auth.js`                                                                                               | Baja      |
| Lógica         | Colisiones concurrentes de índice único (`E11000`) devuelven `500` en lugar de `409 Conflict`.                                                                                                                        | `src/controllers/auth.js`, `src/controllers/users.js`, `src/app.js`                                                     | Media     |
| Lógica         | `app.listen()` y `dbConnect()` se ejecutan al importar el módulo sin `await`; `dbConnect()` silencia errores de conexión con `console.log`.                                                                           | `src/app.js`, `src/config/mongo.js`                                                                                     | Alta      |
| Lógica         | `GET /api/users` devuelve toda la colección sin paginación, filtros ni orden determinista.                                                                                                                            | `src/controllers/users.js`                                                                                              | Media     |
| Pruebas        | Falsos positivos: la suite no valida ausencia de `password`, actualización de contraseña, autorización por rol, escalada de privilegios ni inyección NoSQL.                                                           | `src/tests/auth.test.js`, `src/tests/users.test.js`                                                                     | Alta      |
| Pruebas        | Fixture llamado `'Admin User'` creado con `role: 'user'` y eliminado por el test `DELETE` mientras otros tests reutilizan su token.                                                                                   | `src/tests/users.test.js`                                                                                               | Media     |
| Pruebas        | Token expirado generado con `expiresIn: '0s'`, susceptible a flakiness.                                                                                                                                               | `src/tests/app.test.js`                                                                                                 | Baja      |
| Pruebas        | Dependencia de MongoDB externo (`DB_URI_TEST`) con `dropDatabase()`, ausencia de `.env` local y cero tests unitarios puros.                                                                                           | `src/tests/setup.js`, `jest.config.js`                                                                                  | Alta      |
| Inconsistencia | Respuestas JSON incoherentes: mezcla `data`, `users`, `user`, `id` y `_id` entre controladores, Swagger y Postman.                                                                                                    | `src/controllers/auth.js`, `src/controllers/users.js`, `swagger/swagger.js`, `docs/API-CRUD_TP.postman_collection.json` | Media     |
| Inconsistencia | Tres nombres distintos para la URI de MongoDB (`DB_URI`/`DB_URI_TEST`, `URI`/`URI_TEST`, `MONGODB_URI`) y `DEPLOYMENT_URL` omitida.                                                                                   | `src/config/mongo.js`, `.env.example`, `README.md`                                                                      | Media     |
| Inconsistencia | Licencia contradictoria (`MIT` en `LICENSE` y `README.md` frente a `ISC` en `package.json` y `swagger/swagger.js`).                                                                                                   | `LICENSE`, `package.json`, `swagger/swagger.js`, `README.md`                                                            | Baja      |
| Inconsistencia | `README.md` enlaza a `docs/api-spec.md` inexistente; Swagger omite `bearerAuth` en `GET /api/users` y `GET /api/users/:id`.                                                                                           | `README.md`, `src/controllers/users.js`                                                                                 | Baja      |
| Inconsistencia | Scripts de `package.json` incompatibles con Windows (`NODE_ENV=...` sin `cross-env`) y `"main": "app.js"` incorrecto.                                                                                                 | `package.json`                                                                                                          | Baja      |
| Inconsistencia | Código y archivos muertos: `src/utils/handlePassword.js`, `docs/doc_actualizaciones.txt` y `src/utils/seedAdmin.js` comentado con rutas rotas y doble hash.                                                           | `src/utils/`, `docs/`                                                                                                   | Baja      |

## 2. Escenarios de usuario y criterios de aceptación

### US1 (P1) — Autenticación segura y protección de credenciales

**Objetivo**: garantizar que el registro, el inicio de sesión y la validación de
sesiones mediante JWT operen sin exponer credenciales, con normalización
consistente de email y protección frente a payloads maliciosos.

**Criterio de prueba independiente**: ejecutar flujos de registro, login y
acceso con token contra una base de datos limpia en memoria, verificando que
ninguna respuesta ni lectura de documento exponga `password`, que los emails con
mayúsculas, espacios o puntos se normalicen de forma idéntica y que las entradas
no-string sean rechazadas.

**Escenarios de aceptación**:

1. **Dado** un visitante sin cuenta, **cuando** se registra con `name`, `email`
   y `password` válidos (8 a 72 caracteres, al menos una letra y un número),
   **entonces** la API responde `201`, asigna siempre `role: 'user'` (incluso si
   se envía `role: 'admin'`), devuelve `{ token, user }` sin `password` ni `_id`
   y persiste la contraseña hasheada.
2. **Dado** un usuario registrado con `Juan.Perez+tag@Gmail.com` y espacios
   circundantes, **cuando** inicia sesión con `juan.perez+tag@gmail.com`,
   **entonces** la API responde `200` con token JWT y datos públicos del usuario
   sin `password`.
3. **Dado** un correo ya registrado, **cuando** otro registro usa el mismo email
   (variando mayúsculas o espacios), **entonces** la API responde
   `409 Conflict`.
4. **Dado** un intento de login con `email` como objeto (por ejemplo
   `{ "$ne": "" }`) o tipo no-string, **cuando** envía la petición a
   `/api/auth/login`, **entonces** la API responde `400` con detalle de
   validación sin ejecutar la consulta en base de datos.
5. **Dado** un email inexistente o una contraseña incorrecta, **cuando** se
   invoca `/api/auth/login`, **entonces** la API responde `401` con un mensaje
   genérico idéntico en ambos casos.
6. **Dado** un usuario con JWT válido cuya cuenta fue eliminada de la base de
   datos o cuyo rol cambió, **cuando** accede a una ruta protegida, **entonces**
   la API responde `401` si no existe o aplica el rol vigente almacenado en base
   de datos si cambió.

### US2 (P1) — Control de acceso basado en roles (RBAC) y propiedad del recurso

**Objetivo**: asegurar que cada usuario autenticado acceda únicamente a los
recursos y operaciones permitidos por su rol vigente y propiedad del recurso,
impidiendo la escalada de privilegios y el bloqueo administrativo del sistema.

**Criterio de prueba independiente**: autenticar un usuario con rol `user` y
otro con rol `admin`, verificar que `user` solo gestiona su propio perfil sin
cambiar `role`, que no puede enumerar IDs ajenos y que ningún actor puede
degradar o eliminar al último `admin`.

**Escenarios de aceptación**:

1. **Dado** un usuario autenticado con rol `user`, **cuando** invoca
   `POST /api/users` o `GET /api/users`, **entonces** la API responde
   `403 Forbidden`.
2. **Dado** un usuario autenticado con rol `user`, **cuando** solicita `GET`,
   `PUT`, `PATCH` o `DELETE /api/users/:id` con el ID de otro usuario (exista o
   no en base de datos), **entonces** la API responde `403 Forbidden` antes de
   consultar el recurso objetivo.
3. **Dado** un usuario autenticado con rol `user`, **cuando** envía el campo
   `role` en el body de `PUT` o `PATCH /api/users/:id` sobre su propio ID,
   **entonces** la API responde `403 Forbidden` y conserva su rol original.
4. **Dado** un usuario autenticado con rol `admin`, **cuando** ejecuta `POST`,
   `GET` (listado o detalle), `PUT`, `PATCH` o `DELETE` sobre cualquier usuario
   válido, **entonces** la operación se permite según las reglas de validación y
   negocio.
5. **Dado** un único usuario con rol `admin` en el sistema, **cuando** intenta
   degradarse a `user` (`PUT`/`PATCH`) o eliminarse (`DELETE`), **entonces** la
   API responde `409 Conflict` y conserva al administrador intacto.
6. **Dado** dos o más usuarios con rol `admin`, **cuando** uno se degrada o es
   eliminado, **entonces** la API responde `200` y el sistema mantiene al menos
   un `admin`.

### US3 (P2) — Contrato REST consistente, gestión completa de usuarios y paginación

**Objetivo**: unificar la estructura de respuestas HTTP, distinguir
correctamente entre reemplazo (`PUT`) y actualización parcial (`PATCH`),
re-hashear contraseñas al actualizarlas y proveer paginación determinista en el
listado de usuarios.

**Criterio de prueba independiente**: ejercitar todos los endpoints CRUD
comprobando el formato de envelope, la presencia exclusiva de `id`, la
diferenciación entre `PUT` y `PATCH`, el re-hash de contraseña al actualizar y
los metadatos de paginación y filtrado por `role`.

**Escenarios de aceptación**:

1. **Dado** cualquier respuesta exitosa o de error, **cuando** el cliente recibe
   el JSON, **entonces** las respuestas exitosas usan
   `{ success: true, message, data }` con `id` (sin `_id` ni `password`), y las
   de error usan `{ success: false, message }` (más `errors` exclusivamente en
   errores de validación `400`).
2. **Dado** un usuario existente, **cuando** se ejecuta `PUT /api/users/:id`
   omitiendo `name` o `email`, **entonces** la API responde `400` exigiendo
   ambos campos de reemplazo de perfil (`password` y `role` son opcionales).
3. **Dado** un usuario existente, **cuando** se ejecuta `PATCH /api/users/:id`
   con `{}` o sin ningún campo permitido, **entonces** la API responde `400`.
4. **Dado** una actualización (`PUT` o `PATCH`) que incluye una nueva `password`
   válida, **cuando** la operación finaliza con `200`, **entonces** la
   contraseña se almacena hasheada con `bcrypt`, la contraseña anterior deja de
   funcionar en login y la nueva funciona.
5. **Dado** una actualización que conserva el propio email del usuario,
   **cuando** se envía la petición, **entonces** responde `200`; si se envía el
   email de otro usuario o ocurre una condición de carrera `E11000`, responde
   `409 Conflict`.
6. **Dado** un `admin` que consulta `GET /api/users?page=2&limit=5&role=user`,
   **cuando** existen usuarios en base de datos, **entonces** la API responde
   `200` con `data.users` ordenados por `createdAt` descendente y
   `data.pagination` (`page`, `limit`, `total`, `totalPages`). Parámetros
   inválidos devuelven `400`.

### US4 (P2) — Hardening HTTP, resiliencia operativa y seed administrativo

**Objetivo**: proteger la superficie HTTP de la API, desacoplar la creación de
la aplicación del arranque del servidor, manejar fallos de entorno y apagado
controlado, y ofrecer un script de inicialización administrativo seguro e
idempotente.

**Criterio de prueba independiente**: verificar cabeceras de seguridad, CORS,
límite de `10kb`, `429` al activar rate limiting, endpoint `/health` en estado
conectado y desconectado, validación fail-fast de variables de entorno,
ocultamiento de detalles internos en `production` y doble ejecución idempotente
de `seedAdmin`.

**Escenarios de aceptación**:

1. **Dado** la API ejecutándose, **cuando** responde cualquier solicitud,
   **entonces** incluye cabeceras de seguridad de `helmet`, omite `x-powered-by`
   y solo habilita CORS para los orígenes configurados en `CORS_ORIGIN`.
2. **Dado** un cliente que envía JSON malformado o un body mayor a `10kb`,
   **cuando** realiza la petición, **entonces** la API responde `400` (JSON
   inválido) o `413` (payload demasiado grande) mediante el manejador
   centralizado de errores.
3. **Dado** `NODE_ENV=production` y un error inesperado de servidor, **cuando**
   falla un controlador, **entonces** la API responde `500` con mensaje genérico
   sin exponer `err.message` ni stack traces.
4. **Dado** rate limiting habilitado, **cuando** un cliente supera el umbral
   configurado en `/api` o el umbral estricto en `/api/auth`, **entonces** la
   API responde `429 Too Many Requests`.
5. **Dado** la ausencia de `JWT_SECRET` (o menor a 32 caracteres en producción)
   o de `DB_URI` fuera de `test`, **cuando** arranca el proceso de servidor,
   **entonces** falla inmediatamente con error descriptivo sin iniciar la
   escucha HTTP.
6. **Dado** la ejecución de `GET /health`, **cuando** MongoDB está conectado,
   responde `200` con `data: { status: 'ok', database: 'connected' }`; si está
   desconectado, responde `503`.
7. **Dado** variables `ADMIN_NAME`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` válidas,
   **cuando** se ejecuta `npm run seed:admin` dos veces consecutivas,
   **entonces** la primera crea el usuario `admin` con contraseña correctamente
   hasheada (apto para login) y la segunda no lo duplica.

### US5 (P3) — Suite de pruebas confiable, infraestructura reproducible y documentación alineada

**Objetivo**: eliminar dependencias externas frágiles en pruebas e integración
continua, actualizar el entorno Docker a una versión soportada y mantener una
única fuente de verdad coherente entre código, OpenAPI/Swagger, Postman y
`README.md`.

**Criterio de prueba independiente**: ejecutar `npm test` sin `.env` ni conexión
a Atlas obteniendo cobertura mínima del 85% (incluyendo `src/config/`),
verificar consistencia de licencia `MIT`, variables de entorno y contratos en
Swagger, Postman y `README.md`.

**Escenarios de aceptación**:

1. **Dado** un entorno local o CI sin MongoDB externo ni secretos de Atlas,
   **cuando** se ejecuta `npm test`, **entonces** todas las pruebas unitarias e
   de integración pasan usando `mongodb-memory-server`, sin handles abiertos y
   con cobertura >= 85% en `branches`, `functions`, `lines` y `statements`.
2. **Dado** los archivos del proyecto, **cuando** se inspeccionan licencia,
   variables de entorno y scripts, **entonces** la licencia es `MIT` en todos
   los artefactos, no existen archivos muertos (`src/utils/handlePassword.js`,
   `docs/doc_actualizaciones.txt`) y los scripts de `package.json` funcionan
   tanto en Linux como en Windows.
3. **Dado** la documentación pública en inglés (`README.md`,
   `swagger/swagger.js`, JSDoc y colección/entorno Postman), **cuando** un
   desarrollador consulta cada endpoint, **entonces** rutas, métodos,
   autenticación `bearerAuth`, esquemas de entrada/salida, códigos de estado y
   variables de entorno coinciden con la implementación real.

## 3. Casos borde

- `name` compuesto solo por espacios, de longitud 1 o mayor a 50 caracteres.
- `password` de longitud 7, longitud 73 (límite de `bcrypt`), sin letras o sin
  números.
- `email` con mayúsculas, espacios iniciales/finales, puntos en el usuario local
  o `+tag`.
- `email` o `password` enviados como objetos (`{ "$ne": "" }`), arreglos,
  números o `null`.
- Registro que incluye `role: 'admin'` u otros campos arbitrarios en el body.
- JWT ausente, sin prefijo `Bearer `, con formato malformado, firmado con otro
  secreto, con algoritmo distinto de `HS256` o expirado (`expiresIn: '-1s'`).
- JWT válido perteneciente a un usuario ya eliminado o cuyo rol fue degradado
  tras emitir el token.
- ObjectId con longitud incorrecta, caracteres no hexadecimales o formato válido
  pero inexistente.
- Usuario `user` intentando leer, actualizar o borrar un ID ajeno (existente o
  inexistente) y recibiendo siempre `403` (sin enumeración).
- Usuario `user` enviando `role: 'user'` (mismo rol) o `role: 'admin'` en
  `PUT`/`PATCH`: ambos se rechazan con `403`.
- `PUT /api/users/:id` enviando solo `name` o solo `email` -> `400`.
- `PATCH /api/users/:id` con body `{}` o solo campos desconocidos -> `400`.
- Actualización de perfil conservando el propio email -> `200`.
- Condición de carrera por email duplicado (`E11000`) durante registro, creación
  o actualización -> `409`.
- Degradación o eliminación del único `admin` -> `409`; degradación o
  eliminación con 2 o más `admin` -> `200`.
- `GET /api/users` con `page=0`, `limit=0`, `limit=101`, `page=abc` o
  `role=superadmin` -> `400`.
- JSON sintácticamente inválido en el body -> `400`.
- Body mayor a `10kb` -> `413`.
- Petición desde un origen CORS no autorizado.
- `GET /health` cuando la conexión a MongoDB no está en estado conectado ->
  `503`.
- Arranque sin `JWT_SECRET`, con `JWT_SECRET` corto en producción o sin `DB_URI`
  fuera de `test`.
- Ejecución de `seedAdmin` con credenciales faltantes, contraseña débil o
  administrador ya existente.

## 4. Requisitos funcionales

- **FR-001**: El sistema debe impedir que el campo `password` (en texto plano o
  hash) y el campo `_id` aparezcan en cualquier respuesta HTTP o serialización
  JSON del modelo `User`.
- **FR-002**: El sistema debe validar la contraseña en creación y actualización
  con longitud de 8 a 72 caracteres, al menos una letra y al menos un número.
- **FR-003**: El sistema debe normalizar `email` exclusivamente con `trim` y
  `toLowerCase` de forma uniforme en el modelo, los validadores, el registro, el
  login y las actualizaciones.
- **FR-004**: El sistema debe validar que todos los campos de entrada en
  registro, login, creación y actualización sean de tipo `string` cuando
  corresponda, rechazando objetos o operadores NoSQL con `400`.
- **FR-005**: El sistema debe devolver un mensaje genérico `401` tanto para
  email inexistente como para contraseña incorrecta en `/api/auth/login`.
- **FR-006**: El middleware de autenticación debe verificar la firma JWT con
  algoritmo `HS256` únicamente, confirmar que el usuario sigue existiendo en
  base de datos y adjuntar `req.user` con el `id` y el `role` vigente en base de
  datos.
- **FR-007**: El sistema debe forzar `role: 'user'` en `POST /api/auth/register`
  ignorando cualquier `role` enviado y aplicando allowlist explícita de campos
  en todas las operaciones de escritura.
- **FR-008**: El sistema debe restringir `POST /api/users` y `GET /api/users`
  exclusivamente al rol `admin`.
- **FR-009**: El sistema debe restringir `GET`, `PUT`, `PATCH` y
  `DELETE /api/users/:id` al rol `admin` o al propietario del recurso, evaluando
  dicha regla antes de consultar el documento en base de datos.
- **FR-010**: El sistema debe rechazar con `403` cualquier intento de un usuario
  con rol `user` de enviar el campo `role` en `PUT` o `PATCH /api/users/:id`.
- **FR-011**: El sistema debe impedir degradar o eliminar al último usuario con
  rol `admin`, devolviendo `409 Conflict`.
- **FR-012**: El sistema debe aplicar el envelope
  `{ success: true, message, data }` en respuestas exitosas y
  `{ success: false, message }` (más `errors` solo en `400` de validación) en
  errores.
- **FR-013**: El sistema debe exigir `name` y `email` en `PUT /api/users/:id`
  (`password` y `role` opcionales) y al menos un campo permitido en
  `PATCH /api/users/:id`.
- **FR-014**: Las actualizaciones de usuario deben cargar el documento y
  persistir mediante `save()` para ejecutar el hook `pre('save')` de hashing y
  las validaciones del esquema.
- **FR-015**: El sistema debe devolver `409 Conflict` ante emails duplicados
  detectados por validación o por error de índice único `E11000`.
- **FR-016**: `GET /api/users` debe soportar `page` (entero >= 1, default 1),
  `limit` (entero entre 1 y 100, default 10) y `role` opcional (`user` o
  `admin`), ordenando por `createdAt: -1` y retornando
  `data: { users, pagination }`.
- **FR-017**: El sistema debe incorporar `helmet`, deshabilitar `x-powered-by`,
  limitar el JSON a `10kb`, aplicar CORS por allowlist (`CORS_ORIGIN`) y aplicar
  `rate limiting` general en `/api` y estricto en `/api/auth`.
- **FR-018**: El sistema debe validar de forma fail-fast las variables de
  entorno requeridas al iniciar (`JWT_SECRET` >= 32 caracteres en producción y
  `DB_URI` fuera de `test`).
- **FR-019**: La aplicación Express debe construirse sin efectos secundarios
  (`app.listen()` ni `dbConnect()`); el punto de entrada debe gestionar la
  conexión obligatoria y el graceful shutdown ante `SIGTERM` y `SIGINT`.
- **FR-020**: El manejador centralizado de errores debe mapear `AppError`,
  `SyntaxError`, `ValidationError`, `CastError` y `E11000`, y ocultar detalles
  internos en `production`.
- **FR-021**: El sistema debe exponer `GET /health` reportando estado de
  aplicación y conexión a MongoDB (`200` conectado, `503` desconectado).
- **FR-022**: El script `src/utils/seedAdmin.js` debe ejecutarse vía
  `npm run seed:admin`, leer `ADMIN_NAME`, `ADMIN_EMAIL` y `ADMIN_PASSWORD`
  desde entorno, ser idempotente y delegar el hashing al modelo.
- **FR-023**: Las pruebas deben ejecutarse de forma autocontenida con
  `mongodb-memory-server`, incluir pruebas unitarias puras e integración, y
  alcanzar al menos 85% de cobertura global incluyendo `src/config/`.
- **FR-024**: El proyecto debe unificar licencia a `MIT`, variables de entorno,
  scripts multiplataforma con `cross-env`, eliminar archivos muertos y
  actualizar Docker (`node:22-slim`, usuario no-root, `.dockerignore`) y CI
  (Node 22 sin Atlas).
- **FR-025**: `README.md`, `swagger/swagger.js`, los comentarios JSDoc y los
  archivos de Postman deben documentar fielmente el contrato unificado en
  inglés.

## 5. Entidades clave

- **`User`**: representa una cuenta de usuario del sistema.
     - `id` (derivado de `_id` en serialización): identificador único string
       (ObjectId).
     - `name`: string requerido, `trim`, entre 2 y 50 caracteres.
     - `email`: string requerido, único, `trim`, `lowercase`, formato email
       válido.
     - `password`: string requerido, excluido por defecto (`select: false`) y de
       toda serialización JSON, validado entre 8 y 72 caracteres con al menos
       una letra y un número, almacenado como hash `bcrypt` (10 rondas).
     - `role`: enum `'user' | 'admin'`, valor por defecto `'user'`.
     - `createdAt`, `updatedAt`: marcas de tiempo automáticas.

## 6. Criterios de éxito

- **SC-001**: 0 endpoints exponen `password` (texto plano o hash) o `_id` en sus
  respuestas verificadas por pruebas automáticas.
- **SC-002**: 100% de los intentos verificados de BOLA, BFLA, escalada de rol y
  NoSQL injection son bloqueados con `403` o `400`.
- **SC-003**: El 100% de los usuarios registrados con variantes de mayúsculas,
  espacios o puntos en Gmail pueden iniciar sesión con la misma dirección.
- **SC-004**: El 100% de las actualizaciones de contraseña se almacenan como
  hash `bcrypt` y permiten iniciar sesión únicamente con la nueva clave.
- **SC-005**: `npm test` pasa íntegramente sin conexión a Atlas, sin `.env`
  previo y sin handles abiertos, superando el 85% en branches, functions, lines
  y statements (incluyendo `src/config/`).
- **SC-006**: `npm run seed:admin` es idempotente y produce una cuenta `admin`
  utilizable en `/api/auth/login`.
- **SC-007**: `Dockerfile` usa `node:22-slim` con usuario no-root y
  `.dockerignore`; el workflow de CI ejecuta tests en Node 22 sin secretos
  externos de base de datos.
- **SC-008**: Cero discrepancias entre los endpoints reales,
  `swagger/swagger.js`, `README.md`, `.env.example` y la colección Postman.

## 7. Alcance, exclusiones y supuestos

- **Incluido**: refactorización integral de seguridad, lógica, contrato HTTP,
  testing, Docker, CI, limpieza de archivos muertos y documentación.
- **Excluido**: migración a TypeScript, cambio de framework (se mantiene Express
  5, CommonJS, Mongoose y Jest), refresh tokens, verificación por email,
  recuperación de contraseña o multi-tenancy.
- **Supuestos y acuerdos**:
     - Se autorizan cambios incompatibles (breaking changes) en el envelope JSON
       y en los nombres de variables de entorno para alcanzar un contrato limpio
       y consistente.
     - La documentación técnica pública del repositorio (`README.md` y Swagger)
       se mantiene en inglés por tratarse de un repositorio de portafolio; esta
       especificación y los documentos de auditoría se redactan en español
       profesional neutro.
     - `src/utils/handlePassword.js` y `docs/doc_actualizaciones.txt` se
       eliminan; `docs/Enunciado.md` y `docs/Assignment.pdf` se preservan como
       material histórico del trabajo práctico original.
