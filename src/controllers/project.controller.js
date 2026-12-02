const Project = require('../models/Project');
const Task = require('../models/Task');
const { ApiError, ok } = require('../utils/helpers');

// Busca SIEMPRE por _id + owner: un proyecto ajeno responde 404,
// sin revelar siquiera que existe.
async function findOwned(id, userId) {
  const project = await Project.findOne({ _id: id, owner: userId });
  if (!project) throw new ApiError(404, 'Proyecto no encontrado');
  return project;
}

exports.findOwned = findOwned;

exports.create = async (req, res) => {
  // owner sale del token, nunca del cuerpo de la solicitud.
  const project = await Project.create({ ...req.valid.body, owner: req.user._id });
  ok(res, project, 201);
};

exports.list = async (req, res) => {
  const { page, limit, estado } = req.valid.query;
  const filter = { owner: req.user._id };
  if (estado) filter.estado = estado;
  const [items, total] = await Promise.all([
    Project.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Project.countDocuments(filter),
  ]);
  ok(res, { items, page, limit, total });
};

exports.get = async (req, res) => ok(res, await findOwned(req.valid.params.id, req.user._id));

exports.update = async (req, res) => {
  const project = await findOwned(req.valid.params.id, req.user._id);
  project.set(req.valid.body);
  await project.save();
  ok(res, project);
};

// Solo llega aquí un admin (middleware authorize): puede eliminar cualquier proyecto.
exports.remove = async (req, res) => {
  const project = await Project.findById(req.valid.params.id);
  if (!project) throw new ApiError(404, 'Proyecto no encontrado');
  // Borrado en cascada: las tareas no tienen sentido sin su proyecto.
  const { deletedCount } = await Task.deleteMany({ project: project._id });
  await project.deleteOne();
  ok(res, { message: 'Proyecto eliminado', id: project.id, tareasEliminadas: deletedCount });
};
