const mongoose = require('mongoose');
const config = require('../config/env');

exports.notFound = (req, res) =>
  res.status(404).json({ success: false, message: `Ruta no encontrada: ${req.method} ${req.path}` });

// Manejador central: traduce errores conocidos a JSON y oculta detalles internos en producción.
// eslint-disable-next-line no-unused-vars
exports.errorHandler = (err, _req, res, _next) => {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Error interno del servidor';
  let errors = err.details;

  if (err.type === 'entity.parse.failed') {
    status = 400; message = 'JSON mal formado';
  } else if (err.type === 'entity.too.large') {
    status = 413; message = 'El cuerpo de la solicitud es demasiado grande';
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400; message = 'Datos de entrada inválidos';
    errors = Object.values(err.errors).map((e) => ({ campo: e.path, mensaje: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400; message = 'Identificador inválido';
  } else if (err.code === 11000) {
    status = 409; message = 'El recurso ya existe';
  }

  if (status >= 500) {
    // Se registra el error, nunca el cuerpo de la solicitud (puede contener contraseñas).
    console.error(err);
    if (config.nodeEnv === 'production') message = 'Error interno del servidor';
  }

  const body = { success: false, message };
  if (errors) body.errors = errors;
  if (config.nodeEnv === 'development' && status >= 500) body.stack = err.stack;
  res.status(status).json(body);
};
