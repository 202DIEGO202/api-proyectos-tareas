# API de Proyectos y Tareas

API REST con **Node.js, Express y MongoDB Atlas** (Mongoose) para que cada usuario administre sus proyectos y tareas. Autenticación con **bcrypt + JWT**, validación con **Joi** y despliegue con **Docker Compose + Nginx + Let's Encrypt**.

## Requisitos previos

- Node.js 20 o superior (probado con Node 24) y npm
- Una cuenta en MongoDB Atlas (gratis, clúster M0)
- Para pruebas: Docker (para una MongoDB local) o conexión a internet para `mongodb-memory-server`
- Para desplegar: una VPS Ubuntu con Docker, un dominio y acceso SSH

## Instalación y ejecución local

```bash
npm install
cp .env.example .env      # en Windows: copy .env.example .env
# Edita .env: MONGODB_URI y JWT_SECRET son obligatorios
npm run dev               # recarga automática; o: npm start
npm run seed              # opcional: crea demo@example.com / Demo12345 con datos de ejemplo
```

- API: `http://localhost:3000/api/v1`
- Documentación Swagger: `http://localhost:3000/api/docs`
- Salud: `GET /api/v1/health`

### Pruebas

```bash
npm test
```

Por defecto usan `mongodb-memory-server` (descarga un binario de MongoDB la primera vez). Si la descarga no es posible, usa una MongoDB local en Docker:

```bash
docker run -d --rm --name mongo-test -p 27017:27017 mongo:7
MONGO_TEST_URI=mongodb://127.0.0.1:27017/api_tareas_test npm test
# PowerShell: $env:MONGO_TEST_URI='mongodb://127.0.0.1:27017/api_tareas_test'; npm test
```

Las 28 pruebas ([tests/api.test.js](tests/api.test.js)) cubren: registro, hash de contraseña, login, perfil, token inválido, CRUD completo de proyectos y tareas, filtros y paginación, validaciones, inyección NoSQL, JSON mal formado, límite de tamaño, cabeceras de seguridad y **aislamiento entre usuarios**.

## Configuración de MongoDB Atlas

1. Crea un proyecto y un clúster **M0** en <https://cloud.mongodb.com>.
2. **Database Access** → *Add New Database User*: usuario con contraseña generada y rol *Read and write to any database* (o limitado a la base `api_tareas`).
3. **Network Access** → *Add IP Address*: agrega la IP pública de la VPS (y la tuya para desarrollo). Evita `0.0.0.0/0`.
4. **Database → Connect → Drivers**: copia la cadena `mongodb+srv://...`, sustituye `<password>` y agrega el nombre de la base antes de `?`, por ejemplo `.../api_tareas?retryWrites=true&w=majority`.
5. Pégala en `MONGODB_URI` del `.env`. Si la contraseña tiene caracteres especiales, codifícalos (URL-encode).

## Variables de entorno

| Variable | Obligatoria | Descripción |
|---|---|---|
| `MONGODB_URI` | Sí | Cadena de conexión de Atlas |
| `JWT_SECRET` | Sí | Secreto largo y aleatorio para firmar tokens |
| `JWT_EXPIRES_IN` | No | Vigencia del token (`1h` por defecto) |
| `PORT` | No | Puerto de la API (3000) |
| `NODE_ENV` | No | `development` / `production` |
| `CORS_ORIGINS` | No | Orígenes de navegador permitidos, separados por comas |
| `RATE_LIMIT_MAX` | No | Solicitudes por IP cada 15 min (100) |
| `AUTH_RATE_LIMIT_MAX` | No | Intentos de login/registro por IP cada 15 min (10) |
| `BCRYPT_ROUNDS` | No | Coste de bcrypt (12) |
| `TRUST_PROXY` | No | Proxies de confianza delante de la app (1 = Nginx) |
| `DOMAIN`, `LETSENCRYPT_EMAIL` | Despliegue | Dominio público y correo para Let's Encrypt |

Genera el secreto con: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## Estructura (MVC)

```
src/
├── config/        env.js (variables de entorno), db.js (conexión Mongoose)
├── models/        User, Project, Task  → Modelo: esquema y reglas de los datos
├── controllers/   auth, project, task  → Controlador: lógica de cada operación
├── routes/        index.js             → Rutas: URL + middleware + controlador
├── middleware/    auth (JWT), validate (Joi), errorHandler (errores centralizados)
├── validations/   esquemas Joi de entrada
├── utils/         ApiError, asyncHandler, formato de respuesta
├── app.js         configuración de Express (seguridad, rutas, errores)
└── server.js      arranque: conecta a Mongo y escucha
```

Como es una API, la **vista** es la respuesta JSON. Su formato es uniforme:

```json
{ "success": true,  "data": { ... } }
{ "success": false, "message": "Datos de entrada inválidos", "errors": [{ "campo": "email", "mensaje": "..." }] }
```

Flujo de una solicitud: `ruta → auth → validate → controlador → modelo → JSON`. Cualquier error llega a `errorHandler`.

### Modelos y decisiones

- **Usuario**: `nombre`, `email` (único, en minúsculas), `password` (hash bcrypt, `select: false`), `createdAt`, `updatedAt`.
- **Proyecto**: `nombre`, `descripcion`, `estado` (`activo | pausado | completado | archivado`), `owner`, fechas.
- **Tarea**: `titulo`, `descripcion`, `estado` (`pendiente | en_progreso | completada`), `prioridad` (`baja | media | alta`), `fechaLimite` (opcional), `project`, `owner`, fechas.

Relaciones: un Usuario tiene N Proyectos y un Proyecto tiene N Tareas. La tarea guarda también `owner` (redundante con su proyecto) para filtrar "mis tareas" con una sola consulta indexada. Al eliminar un proyecto se eliminan sus tareas.

## Rutas

Base: `/api/v1`. Las rutas marcadas con 🔒 requieren `Authorization: Bearer <token>`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | Estado de la API y la BD |
| POST | `/auth/register` | Registro → `{ user, token }` |
| POST | `/auth/login` | Inicio de sesión → `{ user, token }` |
| GET 🔒 | `/auth/me` | Perfil del usuario autenticado |
| POST 🔒 | `/projects` | Crear proyecto |
| GET 🔒 | `/projects?page&limit&estado` | Listar mis proyectos |
| GET 🔒 | `/projects/:id` | Consultar proyecto |
| PUT/PATCH 🔒 | `/projects/:id` | Actualizar proyecto |
| DELETE 🔒 | `/projects/:id` | Eliminar proyecto y sus tareas |
| GET 🔒 | `/projects/:id/tasks?estado&prioridad` | Tareas de un proyecto |
| POST 🔒 | `/tasks` | Crear tarea (`project` obligatorio) |
| GET 🔒 | `/tasks?project&estado&prioridad&page&limit` | Listar mis tareas |
| GET 🔒 | `/tasks/:id` | Consultar tarea |
| PUT/PATCH 🔒 | `/tasks/:id` | Actualizar tarea |
| DELETE 🔒 | `/tasks/:id` | Eliminar tarea |

**Códigos:** 200 OK · 201 creado · 204 eliminado · 400 validación · 401 sin token o credenciales inválidas · 404 no existe **o pertenece a otro usuario** · 409 correo duplicado · 413 cuerpo grande · 429 límite de solicitudes · 500 error interno.

PUT y PATCH aceptan actualizaciones parciales (al menos un campo) para mantener una sola regla de validación.

### Ejemplos con curl

```bash
API=http://localhost:3000/api/v1

curl -X POST $API/auth/register -H "Content-Type: application/json" \
  -d '{"nombre":"Ana","email":"ana@example.com","password":"Secreta123"}'

TOKEN=$(curl -s -X POST $API/auth/login -H "Content-Type: application/json" \
  -d '{"email":"ana@example.com","password":"Secreta123"}' | node -pe "JSON.parse(require('fs').readFileSync(0)).data.token")

curl -X POST $API/projects -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"nombre":"Sitio web","descripcion":"Rediseño"}'

curl -X POST $API/tasks -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"titulo":"Portada","prioridad":"alta","fechaLimite":"2026-12-31","project":"<projectId>"}'

curl "$API/projects/<projectId>/tasks?estado=pendiente" -H "Authorization: Bearer $TOKEN"
curl -X PATCH $API/tasks/<taskId> -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"estado":"completada"}'
curl -X DELETE $API/tasks/<taskId> -H "Authorization: Bearer $TOKEN"
```

### Documentación interactiva

- OpenAPI 3: [docs/openapi.json](docs/openapi.json), servida en `/api/docs` (Swagger UI).
- Postman: importa las colecciones y entornos de [docs/postman](docs/postman) (ver "Colecciones de Postman").

## Seguridad

- Contraseñas con **bcrypt** (12 rondas); nunca se devuelven (`select: false` + `toJSON`).
- **JWT HS256** con secreto y vigencia desde el entorno; el algoritmo se fija al verificar.
- **Joi** valida y normaliza todo (trim, minúsculas, tipos, enums, longitudes) y elimina campos desconocidos. Los controladores solo usan `req.valid`.
- Contra **inyección NoSQL**: Joi exige strings/ObjectId, y además Mongoose usa `sanitizeFilter` y `strictQuery`.
- **Propiedad**: toda consulta filtra por `_id + owner`; un recurso ajeno devuelve 404 y el `owner` sale del token, nunca del cuerpo.
- **Helmet**, **CORS** con lista blanca, **rate limit** general y uno más estricto en login/registro, cuerpo JSON limitado a **10 kB**.
- Errores centralizados; en producción no se exponen trazas. Los logs no incluyen cuerpos ni tokens.
- `trust proxy` para funcionar detrás de Nginx con HTTPS; Nginx añade HSTS, TLS 1.2/1.3 y su propio límite.
- Secretos solo en `.env` (ignorado por git); se entrega `.env.example` sin credenciales.

## Despliegue actual (verificado el 1 dic 2026)

- URL: `https://148-113-146-80.sslip.io/api/v1` · Swagger: `https://148-113-146-80.sslip.io/api/docs`
- VPS Ubuntu `148.113.146.80`, carpeta `~/api-tareas`, certificado Let's Encrypt con renovación automática.
- Dominio temporal **sslip.io** (resuelve a la IP de la VPS). Para usar un dominio propio: crea un registro A, cambia `DOMAIN` en `.env` y vuelve a ejecutar `deploy/init-letsencrypt.sh`.
- Base de datos: **MongoDB en contenedor** (`docker-compose.mongo.yml`) mientras no se configure Atlas. Para pasar a Atlas: en `.env` pon la `MONGODB_URI` de Atlas, borra la línea `COMPOSE_FILE` y ejecuta `docker compose up -d --remove-orphans`.

### Colecciones de Postman ([docs/postman](docs/postman))

| Archivo | Uso |
|---|---|
| `API_Proyectos_Tareas.postman_collection.json` | Todas las rutas para usar a mano; guarda token e ids automáticamente |
| `pruebas_automaticas.postman_collection.json` | 28 pasos con 32 verificaciones (auth, CRUD, validaciones, aislamiento). Ejecútala con *Run collection* |
| `Local.postman_environment.json` / `Produccion.postman_environment.json` | Definen `baseUrl` local o HTTPS |

Desde terminal: `npx newman run docs/postman/pruebas_automaticas.postman_collection.json -e docs/postman/Produccion.postman_environment.json`

## Despliegue en VPS Ubuntu (Docker Compose + Nginx + HTTPS)

Arquitectura: `Internet → Nginx :443 (TLS Let's Encrypt) → api:3000 (red interna Docker) → MongoDB Atlas`. La API no publica puertos al exterior.

**Requisitos externos:**
1. Un dominio o subdominio (p. ej. `api.tudominio.com`) con un registro **A** apuntando a la IP de la VPS.
2. Cadena `MONGODB_URI` de Atlas, con la IP de la VPS permitida en *Network Access*.
3. Un correo para Let's Encrypt.

**Pasos en la VPS:**

```bash
# 1. Docker (si no está instalado)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # vuelve a iniciar sesión

# 2. Firewall
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw enable

# 3. Código (git clone o scp) y configuración
cd ~/api-tareas
cp .env.example .env && nano .env      # NODE_ENV=production, MONGODB_URI, JWT_SECRET, DOMAIN, LETSENCRYPT_EMAIL, CORS_ORIGINS
chmod 600 .env

# 4. Certificado + arranque (STAGING=1 para un ensayo sin límites de Let's Encrypt)
chmod +x deploy/init-letsencrypt.sh
./deploy/init-letsencrypt.sh

# 5. Verificación
curl https://$DOMAIN/api/v1/health
docker compose ps && docker compose logs -f api
```

Actualizar: `git pull && docker compose up -d --build api`. Los certificados se renuevan solos (contenedor `certbot`). Para cargar datos de ejemplo en producción: `docker compose exec api node scripts/seed.js`.
