const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const { ApiError, asyncHandler } = require('../utils/helpers');

// Exige "Authorization: Bearer <token>" y carga el usuario en req.user.
module.exports = asyncHandler(async (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Token de autenticación requerido');

  let payload;
  try {
    // Se fija el algoritmo para impedir tokens con "alg: none" u otros.
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new ApiError(401, 'Token inválido o expirado');
  }

  const user = await User.findById(payload.sub);
  if (!user) throw new ApiError(401, 'El usuario del token ya no existe');
  req.user = user;
  next();
});
