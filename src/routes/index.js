const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const config = require('../config/env');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const authorize = require('../middleware/authorize');
const v = require('../validations');
const { asyncHandler: h } = require('../utils/helpers');
const authC = require('../controllers/auth.controller');
const projectC = require('../controllers/project.controller');
const taskC = require('../controllers/task.controller');

const router = express.Router();

// ---------- Salud ----------
router.get('/health', (_req, res) =>
  res.json({ success: true, data: { status: 'ok', db: mongoose.connection.readyState === 1 ? 'up' : 'down' } }));

// ---------- Auth (límite más estricto contra fuerza bruta) ----------
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.authRateLimitMax,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Demasiados intentos, intenta más tarde' },
});
router.post('/auth/register', authLimiter, validate(v.auth.register), h(authC.register));
// Registrar un admin: requiere token (401) de un admin (403).
router.post('/auth/register-admin', auth, authorize('admin'), validate(v.auth.register), h(authC.registerAdmin));
router.post('/auth/login', authLimiter, validate(v.auth.login), h(authC.login));
router.get('/auth/me', auth, h(authC.me));

// ---------- Proyectos (privado) ----------
const projects = express.Router();
projects.use(auth);
projects.route('/')
  .post(validate(v.project.create), h(projectC.create))
  .get(validate(v.project.list), h(projectC.list));
projects.route('/:id')
  .get(validate(v.project.byId), h(projectC.get))
  .put(validate(v.project.update), h(projectC.update))
  .patch(validate(v.project.update), h(projectC.update))
  .delete(authorize('admin'), validate(v.project.byId), h(projectC.remove)); // solo admin (403)
projects.get('/:id/tasks', validate(v.task.byProject), h(taskC.listByProject));
router.use('/projects', projects);

// ---------- Tareas (privado) ----------
const tasks = express.Router();
tasks.use(auth);
tasks.route('/')
  .post(validate(v.task.create), h(taskC.create))
  .get(validate(v.task.list), h(taskC.list));
tasks.route('/:id')
  .get(validate(v.task.byId), h(taskC.get))
  .put(validate(v.task.update), h(taskC.update))
  .patch(validate(v.task.update), h(taskC.update))
  .delete(authorize('admin'), validate(v.task.byId), h(taskC.remove)); // solo admin (403)
router.use('/tasks', tasks);

module.exports = router;
