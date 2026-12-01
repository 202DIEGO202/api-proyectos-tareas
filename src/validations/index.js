const Joi = require('joi');
const Project = require('../models/Project');
const Task = require('../models/Task');

const objectId = Joi.string().hex().length(24).messages({ 'string.length': 'Identificador inválido', 'string.hex': 'Identificador inválido' });
const idParam = Joi.object({ id: objectId.required() });
const pagination = {
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
};

// ---------- Auth ----------
const auth = {
  register: {
    body: Joi.object({
      nombre: Joi.string().trim().min(2).max(80).required(),
      email: Joi.string().trim().lowercase().email().max(120).required(),
      // bcrypt solo usa los primeros 72 bytes, por eso el máximo.
      password: Joi.string().min(8).max(72)
        .pattern(/[A-Za-z]/, 'letra').pattern(/\d/, 'número').required()
        .messages({ 'string.pattern.name': 'La contraseña debe incluir al menos un(a) {#name}' }),
    }),
  },
  login: {
    body: Joi.object({
      email: Joi.string().trim().lowercase().email().required(),
      password: Joi.string().max(72).required(),
    }),
  },
};

// ---------- Proyectos ----------
const pf = {
  nombre: Joi.string().trim().min(1).max(120),
  descripcion: Joi.string().trim().allow('').max(2000),
  estado: Joi.string().valid(...Project.ESTADOS),
};
const project = {
  create: { body: Joi.object({ ...pf, nombre: pf.nombre.required() }) },
  // PUT y PATCH comparten esquema: actualización parcial, al menos un campo.
  update: { params: idParam, body: Joi.object(pf).min(1) },
  byId: { params: idParam },
  list: { query: Joi.object({ ...pagination, estado: pf.estado }) },
};

// ---------- Tareas ----------
const tf = {
  titulo: Joi.string().trim().min(1).max(150),
  descripcion: Joi.string().trim().allow('').max(2000),
  estado: Joi.string().valid(...Task.ESTADOS),
  prioridad: Joi.string().valid(...Task.PRIORIDADES),
  fechaLimite: Joi.date().iso().allow(null),
  project: objectId,
};
const taskFilters = { ...pagination, estado: tf.estado, prioridad: tf.prioridad };
const task = {
  create: { body: Joi.object({ ...tf, titulo: tf.titulo.required(), project: objectId.required() }) },
  update: { params: idParam, body: Joi.object(tf).min(1) },
  byId: { params: idParam },
  list: { query: Joi.object({ ...taskFilters, project: objectId }) },
  byProject: { params: idParam, query: Joi.object(taskFilters) },
};

module.exports = { auth, project, task };
