// Error de aplicación con código HTTP; el manejador central lo traduce a JSON.
class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

// Envuelve controladores async para enviar sus errores al middleware central.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Formato uniforme de éxito: { success: true, data }.
const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

module.exports = { ApiError, asyncHandler, ok };
