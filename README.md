# API de Proyectos y Tareas

API REST con **Node.js, Express y MongoDB** (Mongoose) para administrar proyectos y sus tareas. Tiene registro y login con **bcrypt + JWT**, validación con **Zod**, y **eliminar está reservado al rol admin**. No tiene frontend: se prueba con Postman o EchoAPI.

- **En producción (HTTPS):** `https://148-113-146-80.sslip.io/api/v1` · Swagger: `https://148-113-146-80.sslip.io/api/docs`
- **Colecciones de Postman:** [docs/postman](docs/postman)

## Instalación y ejecución

Requisitos: Node.js 20 o superior, y MongoDB (Atlas o local).

```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env  → completa MONGODB_URI y JWT_SECRET
npm run dev                 # o: npm start
```

Crear un administrador: el **primero** se crea en el servidor (regístralo normalmente y luego ejecuta el script de abajo). Los siguientes los puede crear un admin con `POST /auth/register-admin`.

```bash
node scripts/crear-admin.js correo@ejemplo.com
```

Otros comandos:
- `npm test`: 33 pruebas automáticas.
- `npm run seed`: datos de ejemplo.

## Variables de entorno

| Variable | Obligatoria | Descripción |
|---|---|---|
| `MONGODB_URI` | Sí | Cadena de conexión a MongoDB / Atlas |
| `JWT_SECRET` | Sí | Secreto largo y aleatorio para firmar los tokens |
| `JWT_EXPIRES_IN` | No | Caducidad del token (por defecto `1h`) |
| `PORT` | No | Puerto (3000) |
| `NODE_ENV` | No | `development` o `production` (en producción no se muestran trazas) |
| `CORS_ORIGINS` | No | Orígenes permitidos, separados por comas |
| `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` | No | Peticiones por IP cada 15 min (general / login y registro) |

`.env` está en `.gitignore`; en el repositorio solo está [.env.example](.env.example), sin credenciales.

## Endpoints

Base: `/api/v1`. 🔒 = requiere `Authorization: Bearer <token>`. 👑 = requiere rol **admin**.

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| POST | `/auth/register` | Registro (siempre rol `user`) | 201, 400, 409 |
| POST 🔒👑 | `/auth/register-admin` | Registrar un admin (solo otro admin puede) | 201, 400, 401, **403**, 409 |
| POST | `/auth/login` | Login → devuelve el JWT | 200, 400, 401 |
| GET 🔒 | `/auth/me` | Perfil del usuario autenticado | 200, 401 |
| POST 🔒 | `/projects` | Crear proyecto | 201, 400, 401 |
| GET 🔒 | `/projects?estado=&page=&limit=` | Listar mis proyectos (con filtros) | 200, 401 |
| GET 🔒 | `/projects/:id` | Ver un proyecto | 200, 400, 401, 404 |
| PUT / PATCH 🔒 | `/projects/:id` | Editar proyecto | 200, 400, 401, 404 |
| DELETE 🔒👑 | `/projects/:id` | Eliminar proyecto y sus tareas | 200, 401, **403**, 404 |
| GET 🔒 | `/projects/:id/tasks` | Tareas de un proyecto | 200, 401, 404 |
| POST 🔒 | `/tasks` | Crear tarea | 201, 400, 401, 404 |
| GET 🔒 | `/tasks?estado=&prioridad=&project=` | Listar mis tareas (con filtros) | 200, 401 |
| GET 🔒 | `/tasks/:id` | Ver una tarea | 200, 400, 401, 404 |
| PUT / PATCH 🔒 | `/tasks/:id` | Editar tarea | 200, 400, 401, 404 |
| DELETE 🔒👑 | `/tasks/:id` | Eliminar tarea | 200, 401, **403**, 404 |
| GET | `/health` | Estado de la API y de la base de datos | 200 |

Todas las respuestas son JSON:
- éxito: `{ "success": true, "data": … }`
- error: `{ "success": false, "message": "…", "errors": [{ "campo", "mensaje" }] }`

Una ruta inexistente devuelve un **404 en JSON**.

## Modelos

- **User**: `nombre`, `email` (único), `password` (hash bcrypt, nunca se devuelve), `rol` (`user` | `admin`), fechas.
- **Project**: `nombre` (obligatorio), `descripcion`, `estado` (`activo` | `pausado` | `completado` | `archivado`), `owner` → User, fechas.
- **Task**: `titulo` (obligatorio), `descripcion`, `estado`, `prioridad` (`baja` | `media` | `alta`), `fechaLimite`, `project` → Project, `owner` → User, fechas.

Cada usuario solo ve y edita lo suyo; el `owner` sale del token, nunca del body. Un admin puede eliminar cualquier proyecto o tarea.

## Estructura

```
src/
├── config/       variables de entorno y conexión a MongoDB
├── models/       User, Project, Task (Mongoose)
├── controllers/  lógica de auth, proyectos y tareas
├── routes/       rutas → middleware → controlador
├── middleware/   auth (JWT, 401) · authorize (rol, 403) · validate (Zod, 400) · errorHandler (JSON sin trazas)
├── validations/  esquemas Zod para crear y editar
└── app.js · server.js
```

## Demo (3 minutos)

En Postman, importa [docs/postman](docs/postman) y selecciona el entorno **Producción**, con `adminEmail` y `adminPassword` completos. Luego ejecuta la carpeta **Demo**:

1. **Registro y login**: muestra el token (201 / 200).
2. **Crear un proyecto con token**: 201.
3. **La misma petición sin token**: 401.
4. **Eliminar con un usuario normal**: 403; **con un admin**: 200.

La colección **Pruebas automáticas** recorre todo con *Run collection*: 33 peticiones y 36 verificaciones.

## Cumplimiento del checklist

| Requisito | Dónde |
|---|---|
| Modelo del recurso (≥ 4 campos, tipos, obligatorios) y modelo de usuario | `src/models/` |
| CRUD completo (crear, listar, ver uno, editar, eliminar) | `src/controllers/`, `src/routes/` |
| Rutas, controladores y modelos | estructura `src/` |
| Códigos 200, 201, 400, 401, 403, 404 | tabla de endpoints · `tests/api.test.js` |
| Validación con **Zod** al crear y editar | `src/validations/index.js`, `src/middleware/validate.js` |
| Middleware de errores en JSON, sin trazas | `src/middleware/errorHandler.js` |
| 404 JSON en rutas inexistentes | `notFound` en `errorHandler.js` |
| Registro y login con **bcrypt** | `src/models/User.js` |
| Login devuelve **JWT con caducidad** | `src/controllers/auth.controller.js` (`JWT_EXPIRES_IN`) |
| Crear, editar y eliminar piden token (401) | `src/middleware/auth.js` |
| Eliminar solo **admin** (403) | `src/middleware/authorize.js` |
| `.env` y `.env.example`; `.env` fuera de GitHub | `.gitignore` |
| Extra: filtros por query params | `?estado=`, `?prioridad=`, `?project=`, paginación |
| Extra: relación con otra colección | Task → Project → User |
| Extra: despliegue | VPS con Docker, Nginx y HTTPS ([docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)) |

Seguridad adicional: Helmet, CORS, rate limit, límite de 10 kB en el cuerpo, protección contra inyección NoSQL y aislamiento entre usuarios.
