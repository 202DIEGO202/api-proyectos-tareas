// Pruebas de integración con una MongoDB en memoria (no requieren Atlas).
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'secreto-solo-para-pruebas';
process.env.BCRYPT_ROUNDS = '4'; // más rápido en pruebas
process.env.AUTH_RATE_LIMIT_MAX = '1000';
process.env.RATE_LIMIT_MAX = '10000';

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDB } = require('../src/config/db');
const app = require('../src/app');
const User = require('../src/models/User');

let mongo;
const api = request(app);
const base = '/api/v1';

// Usa MONGO_TEST_URI si existe (p. ej. un contenedor mongo local); si no, MongoDB en memoria.
beforeAll(async () => {
  let uri = process.env.MONGO_TEST_URI;
  if (!uri) {
    mongo = await MongoMemoryServer.create();
    uri = mongo.getUri();
  }
  await connectDB(uri);
  await mongoose.connection.dropDatabase(); // parte de una BD vacía
  await mongoose.model('User').syncIndexes(); // índice único de email
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

async function registrar(email, nombre = 'Usuario') {
  const res = await api.post(`${base}/auth/register`).send({ nombre, email, password: 'Secreta123' });
  expect(res.status).toBe(201);
  return { token: res.body.data.token, user: res.body.data.user };
}
const bearer = (t) => ({ Authorization: `Bearer ${t}` });

// Registra un usuario, lo promueve a admin en la BD (como hace scripts/crear-admin.js) y hace login.
async function registrarAdmin(email) {
  await registrar(email, 'Admin');
  await User.updateOne({ email }, { rol: 'admin' });
  const res = await api.post(`${base}/auth/login`).send({ email, password: 'Secreta123' });
  return res.body.data.token;
}

describe('Salud y rutas', () => {
  test('GET /health responde ok', async () => {
    const res = await api.get(`${base}/health`);
    expect(res.status).toBe(200);
    expect(res.body.data.db).toBe('up');
  });
  test('ruta inexistente → 404 JSON', async () => {
    const res = await api.get(`${base}/nada`);
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
  test('JSON mal formado → 400', async () => {
    const res = await api.post(`${base}/auth/login`).set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('JSON mal formado');
  });
  test('cuerpo demasiado grande → 413', async () => {
    const res = await api.post(`${base}/auth/register`).send({ nombre: 'x'.repeat(20000), email: 'a@b.co', password: 'Secreta123' });
    expect(res.status).toBe(413);
  });
  test('cabeceras de seguridad de Helmet', async () => {
    const res = await api.get(`${base}/health`);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('Registro y autenticación', () => {
  test('registra, hashea la contraseña y no la devuelve', async () => {
    const res = await api.post(`${base}/auth/register`).send({ nombre: ' Ana ', email: ' ANA@Example.com ', password: 'Secreta123' });
    expect(res.status).toBe(201);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.user.email).toBe('ana@example.com'); // normalizado
    expect(res.body.data.user.nombre).toBe('Ana');
    const enBd = await User.findOne({ email: 'ana@example.com' }).select('+password');
    expect(enBd.password).not.toBe('Secreta123');
    expect(enBd.password).toMatch(/^\$2[aby]\$/); // formato bcrypt
  });
  test('correo duplicado → 409', async () => {
    const res = await api.post(`${base}/auth/register`).send({ nombre: 'Ana', email: 'ana@example.com', password: 'Secreta123' });
    expect(res.status).toBe(409);
  });
  test('validaciones de registro → 400 con detalle', async () => {
    const res = await api.post(`${base}/auth/register`).send({ nombre: 'A', email: 'no-es-correo', password: 'corta' });
    expect(res.status).toBe(400);
    const campos = res.body.errors.map((e) => e.campo);
    expect(campos).toEqual(expect.arrayContaining(['nombre', 'email', 'password']));
  });
  test('login correcto devuelve token', async () => {
    const res = await api.post(`${base}/auth/login`).send({ email: 'ana@example.com', password: 'Secreta123' });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeDefined();
  });
  test('login con contraseña incorrecta → 401', async () => {
    const res = await api.post(`${base}/auth/login`).send({ email: 'ana@example.com', password: 'Incorrecta1' });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Credenciales inválidas');
  });
  test('inyección NoSQL en login es rechazada', async () => {
    const res = await api.post(`${base}/auth/login`).send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
  });
  test('/auth/me sin token → 401, con token → perfil', async () => {
    expect((await api.get(`${base}/auth/me`)).status).toBe(401);
    expect((await api.get(`${base}/auth/me`).set(bearer('token.falso.x'))).status).toBe(401);
    const { token } = await registrar('perfil@example.com', 'Perfil');
    const res = await api.get(`${base}/auth/me`).set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('perfil@example.com');
    expect(res.body.data.user.password).toBeUndefined();
  });
  test('el registro siempre crea rol "user" aunque se envíe rol admin', async () => {
    const res = await api.post(`${base}/auth/register`).send({ nombre: 'Pícaro', email: 'picaro@example.com', password: 'Secreta123', rol: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.rol).toBe('user');
  });
  test('el JWT incluye id, rol y caducidad', async () => {
    const res = await api.post(`${base}/auth/login`).send({ email: 'ana@example.com', password: 'Secreta123' });
    const payload = JSON.parse(Buffer.from(res.body.data.token.split('.')[1], 'base64url').toString());
    expect(payload.sub).toBeDefined();
    expect(payload.rol).toBe('user');
    expect(payload.exp - payload.iat).toBe(3600); // JWT_EXPIRES_IN=1h
  });
});

describe('CRUD de proyectos y tareas', () => {
  let token; let adminToken; let projectId; let taskId;

  beforeAll(async () => {
    ({ token } = await registrar('crud@example.com'));
    adminToken = await registrarAdmin('admin-crud@example.com');
  });

  test('crear sin token → 401', async () => {
    const res = await api.post(`${base}/projects`).send({ nombre: 'Sin token' });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('crear proyecto', async () => {
    const res = await api.post(`${base}/projects`).set(bearer(token)).send({ nombre: 'Web', descripcion: 'Sitio', owner: '000000000000000000000000' });
    expect(res.status).toBe(201);
    expect(res.body.data.estado).toBe('activo');
    projectId = res.body.data.id;
  });
  test('owner no se puede falsificar desde el cuerpo', async () => {
    const me = await api.get(`${base}/auth/me`).set(bearer(token));
    const res = await api.get(`${base}/projects/${projectId}`).set(bearer(token));
    expect(res.body.data.owner).toBe(me.body.data.user.id);
  });
  test('proyecto sin nombre o estado inválido → 400', async () => {
    expect((await api.post(`${base}/projects`).set(bearer(token)).send({ descripcion: 'x' })).status).toBe(400);
    expect((await api.post(`${base}/projects`).set(bearer(token)).send({ nombre: 'x', estado: 'raro' })).status).toBe(400);
  });
  test('listar y consultar proyectos', async () => {
    const list = await api.get(`${base}/projects`).set(bearer(token));
    expect(list.status).toBe(200);
    expect(list.body.data.total).toBe(1);
    const one = await api.get(`${base}/projects/${projectId}`).set(bearer(token));
    expect(one.body.data.nombre).toBe('Web');
  });
  test('id mal formado → 400', async () => {
    expect((await api.get(`${base}/projects/123`).set(bearer(token))).status).toBe(400);
  });
  test('PATCH y PUT de proyecto', async () => {
    const p = await api.patch(`${base}/projects/${projectId}`).set(bearer(token)).send({ estado: 'pausado' });
    expect(p.status).toBe(200);
    expect(p.body.data.estado).toBe('pausado');
    const u = await api.put(`${base}/projects/${projectId}`).set(bearer(token)).send({ nombre: 'Web v2', estado: 'activo' });
    expect(u.body.data.nombre).toBe('Web v2');
    expect((await api.patch(`${base}/projects/${projectId}`).set(bearer(token)).send({})).status).toBe(400);
  });
  test('crear tarea en el proyecto', async () => {
    const res = await api.post(`${base}/tasks`).set(bearer(token))
      .send({ titulo: 'Portada', prioridad: 'alta', fechaLimite: '2026-12-31', project: projectId });
    expect(res.status).toBe(201);
    expect(res.body.data.estado).toBe('pendiente');
    expect(res.body.data.fechaLimite).toBe('2026-12-31T00:00:00.000Z');
    taskId = res.body.data.id;
    await api.post(`${base}/tasks`).set(bearer(token)).send({ titulo: 'Menú', project: projectId });
  });
  test('validaciones de tarea → 400', async () => {
    const res = await api.post(`${base}/tasks`).set(bearer(token)).send({ titulo: '', prioridad: 'urgente', fechaLimite: 'mañana' });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.campo)).toEqual(expect.arrayContaining(['titulo', 'prioridad', 'fechaLimite', 'project']));
  });
  test('tarea en proyecto inexistente → 404', async () => {
    const res = await api.post(`${base}/tasks`).set(bearer(token)).send({ titulo: 'x', project: new mongoose.Types.ObjectId().toString() });
    expect(res.status).toBe(404);
  });
  test('listar tareas, filtrar y consultar por proyecto', async () => {
    expect((await api.get(`${base}/tasks`).set(bearer(token))).body.data.total).toBe(2);
    expect((await api.get(`${base}/tasks?prioridad=alta`).set(bearer(token))).body.data.total).toBe(1);
    const byP = await api.get(`${base}/projects/${projectId}/tasks`).set(bearer(token));
    expect(byP.status).toBe(200);
    expect(byP.body.data.total).toBe(2);
    expect((await api.get(`${base}/tasks?limit=1&page=2`).set(bearer(token))).body.data.items).toHaveLength(1);
  });
  test('consultar, actualizar y eliminar tarea', async () => {
    expect((await api.get(`${base}/tasks/${taskId}`).set(bearer(token))).body.data.titulo).toBe('Portada');
    const p = await api.patch(`${base}/tasks/${taskId}`).set(bearer(token)).send({ estado: 'completada' });
    expect(p.body.data.estado).toBe('completada');
  });
  test('eliminar sin token → 401, usuario normal → 403, admin → 200', async () => {
    expect((await api.delete(`${base}/tasks/${taskId}`)).status).toBe(401);
    const normal = await api.delete(`${base}/tasks/${taskId}`).set(bearer(token));
    expect(normal.status).toBe(403);
    expect(normal.body.message).toMatch(/admin/);
    const admin = await api.delete(`${base}/tasks/${taskId}`).set(bearer(adminToken));
    expect(admin.status).toBe(200);
    expect(admin.body.data.message).toBe('Tarea eliminada');
    expect((await api.get(`${base}/tasks/${taskId}`).set(bearer(token))).status).toBe(404);
  });
  test('admin elimina un proyecto ajeno y sus tareas en cascada', async () => {
    expect((await api.delete(`${base}/projects/${projectId}`).set(bearer(token))).status).toBe(403);
    const res = await api.delete(`${base}/projects/${projectId}`).set(bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.tareasEliminadas).toBe(1);
    expect((await api.get(`${base}/projects/${projectId}`).set(bearer(token))).status).toBe(404);
    expect((await api.get(`${base}/tasks`).set(bearer(token))).body.data.total).toBe(0);
  });
  test('registro de admin: sin token 401, usuario normal 403, admin 201', async () => {
    const nuevo = { nombre: 'Admin Dos', email: 'admin2@example.com', password: 'Secreta123' };
    expect((await api.post(`${base}/auth/register-admin`).send(nuevo)).status).toBe(401);
    expect((await api.post(`${base}/auth/register-admin`).set(bearer(token)).send(nuevo)).status).toBe(403);
    const res = await api.post(`${base}/auth/register-admin`).set(bearer(adminToken)).send(nuevo);
    expect(res.status).toBe(201);
    expect(res.body.data.user.rol).toBe('admin');
    expect(res.body.data.user.password).toBeUndefined();
    expect((await api.post(`${base}/auth/register-admin`).set(bearer(adminToken)).send(nuevo)).status).toBe(409);
    const login = await api.post(`${base}/auth/login`).send({ email: nuevo.email, password: nuevo.password });
    expect(login.body.data.user.rol).toBe('admin');
  });
  test('admin: eliminar algo inexistente → 404', async () => {
    const id = new mongoose.Types.ObjectId().toString();
    expect((await api.delete(`${base}/projects/${id}`).set(bearer(adminToken))).status).toBe(404);
  });
});

describe('Aislamiento entre usuarios', () => {
  let a; let b; let projectA; let taskA;

  beforeAll(async () => {
    a = (await registrar('a@example.com')).token;
    b = (await registrar('b@example.com')).token;
    projectA = (await api.post(`${base}/projects`).set(bearer(a)).send({ nombre: 'De A' })).body.data.id;
    taskA = (await api.post(`${base}/tasks`).set(bearer(a)).send({ titulo: 'Tarea A', project: projectA })).body.data.id;
  });

  test('B no ve los proyectos ni tareas de A en listados', async () => {
    expect((await api.get(`${base}/projects`).set(bearer(b))).body.data.total).toBe(0);
    expect((await api.get(`${base}/tasks`).set(bearer(b))).body.data.total).toBe(0);
  });
  test('B recibe 404 al consultar o modificar recursos de A, y 403 al intentar borrarlos', async () => {
    expect((await api.get(`${base}/projects/${projectA}`).set(bearer(b))).status).toBe(404);
    expect((await api.patch(`${base}/projects/${projectA}`).set(bearer(b)).send({ nombre: 'hack' })).status).toBe(404);
    expect((await api.delete(`${base}/projects/${projectA}`).set(bearer(b))).status).toBe(403);
    expect((await api.get(`${base}/projects/${projectA}/tasks`).set(bearer(b))).status).toBe(404);
    expect((await api.get(`${base}/tasks/${taskA}`).set(bearer(b))).status).toBe(404);
    expect((await api.put(`${base}/tasks/${taskA}`).set(bearer(b)).send({ titulo: 'hack' })).status).toBe(404);
    expect((await api.delete(`${base}/tasks/${taskA}`).set(bearer(b))).status).toBe(403);
  });
  test('B no puede crear tareas en el proyecto de A ni mover la suya allí', async () => {
    expect((await api.post(`${base}/tasks`).set(bearer(b)).send({ titulo: 'intrusa', project: projectA })).status).toBe(404);
    const pB = (await api.post(`${base}/projects`).set(bearer(b)).send({ nombre: 'De B' })).body.data.id;
    const tB = (await api.post(`${base}/tasks`).set(bearer(b)).send({ titulo: 'B', project: pB })).body.data.id;
    expect((await api.patch(`${base}/tasks/${tB}`).set(bearer(b)).send({ project: projectA })).status).toBe(404);
  });
  test('los datos de A siguen intactos', async () => {
    const res = await api.get(`${base}/projects/${projectA}`).set(bearer(a));
    expect(res.body.data.nombre).toBe('De A');
    expect((await api.get(`${base}/tasks/${taskA}`).set(bearer(a))).status).toBe(200);
  });
});
