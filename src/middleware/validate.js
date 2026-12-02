const { ApiError } = require('../utils/helpers');

// Valida params/query/body con esquemas Zod (al crear, editar, listar y consultar).
// - Los campos no declarados se descartan.
// - El valor normalizado queda en req.valid y es lo ÚNICO que usan los controladores.
module.exports = (schemas) => (req, _res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        campo: i.path.join('.') || part,
        mensaje: i.message,
      }));
      return next(new ApiError(400, 'Datos de entrada inválidos', details));
    }
    req.valid[part] = result.data;
  }
  next();
};
