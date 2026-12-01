const { ApiError } = require('../utils/helpers');

// Valida params/query/body con esquemas Joi.
// - stripUnknown elimina campos no declarados (p. ej. "owner" o "$where").
// - El valor normalizado queda en req.valid y es lo ÚNICO que usan los controladores.
module.exports = (schemas) => (req, _res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const { error, value } = schemas[part].validate(req[part] ?? {}, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });
    if (error) {
      const details = error.details.map((d) => ({ campo: d.path.join('.'), mensaje: d.message }));
      return next(new ApiError(400, 'Datos de entrada inválidos', details));
    }
    req.valid[part] = value;
  }
  next();
};
