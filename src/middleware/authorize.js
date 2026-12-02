const { ApiError } = require('../utils/helpers');

// Autorización por rol. Se usa DESPUÉS de auth (necesita req.user).
// 401 = no sé quién eres (lo resuelve auth); 403 = sé quién eres, pero no tienes permiso.
module.exports = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.rol)) {
    return next(new ApiError(403, `Acceso denegado: se requiere rol ${roles.join(' o ')}`));
  }
  next();
};
