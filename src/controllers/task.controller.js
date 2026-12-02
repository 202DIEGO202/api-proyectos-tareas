const Task = require('../models/Task');
const { ApiError, ok } = require('../utils/helpers');
const { findOwned: findOwnedProject } = require('./project.controller');

async function findOwned(id, userId) {
  const task = await Task.findOne({ _id: id, owner: userId });
  if (!task) throw new ApiError(404, 'Tarea no encontrada');
  return task;
}

async function paginate(filter, { page, limit }) {
  const [items, total] = await Promise.all([
    Task.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Task.countDocuments(filter),
  ]);
  return { items, page, limit, total };
}

// Construye el filtro solo con valores ya validados por Joi.
function buildFilter(userId, { estado, prioridad, project }) {
  const filter = { owner: userId };
  if (estado) filter.estado = estado;
  if (prioridad) filter.prioridad = prioridad;
  if (project) filter.project = project;
  return filter;
}

exports.create = async (req, res) => {
  // Solo se pueden crear tareas dentro de proyectos propios.
  await findOwnedProject(req.valid.body.project, req.user._id);
  const task = await Task.create({ ...req.valid.body, owner: req.user._id });
  ok(res, task, 201);
};

exports.list = async (req, res) => {
  const q = req.valid.query;
  ok(res, await paginate(buildFilter(req.user._id, q), q));
};

exports.listByProject = async (req, res) => {
  const project = await findOwnedProject(req.valid.params.id, req.user._id);
  const q = { ...req.valid.query, project: project._id };
  ok(res, await paginate(buildFilter(req.user._id, q), q));
};

exports.get = async (req, res) => ok(res, await findOwned(req.valid.params.id, req.user._id));

exports.update = async (req, res) => {
  const task = await findOwned(req.valid.params.id, req.user._id);
  // Si se mueve la tarea a otro proyecto, ese proyecto también debe ser propio.
  if (req.valid.body.project) await findOwnedProject(req.valid.body.project, req.user._id);
  task.set(req.valid.body);
  await task.save();
  ok(res, task);
};

// Solo llega aquí un admin (middleware authorize): puede eliminar cualquier tarea.
exports.remove = async (req, res) => {
  const task = await Task.findById(req.valid.params.id);
  if (!task) throw new ApiError(404, 'Tarea no encontrada');
  await task.deleteOne();
  ok(res, { message: 'Tarea eliminada', id: task.id });
};
