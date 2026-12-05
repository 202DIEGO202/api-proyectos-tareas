const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const { ApiError, ok } = require('../utils/helpers');

const signToken = (user) =>
  jwt.sign({ sub: user.id, rol: user.rol }, config.jwtSecret, { expiresIn: config.jwtExpiresIn, algorithm: 'HS256' });

exports.register = async (req, res) => {
  const { nombre, email, password } = req.valid.body;
  if (await User.exists({ email })) throw new ApiError(409, 'El correo ya está registrado');
  const user = await User.create({ nombre, email, password });
  ok(res, { user, token: signToken(user) }, 201);
};

// Registro de administradores: solo un admin autenticado llega aquí (middleware authorize).
// No devuelve token: el nuevo admin inicia sesión con su propio login.
exports.registerAdmin = async (req, res) => {
  const { nombre, email, password } = req.valid.body;
  if (await User.exists({ email })) throw new ApiError(409, 'El correo ya está registrado');
  const user = await User.create({ nombre, email, password, rol: 'admin' });
  ok(res, { user }, 201);
};

exports.login = async (req, res) => {
  const { email, password } = req.valid.body;
  const user = await User.findOne({ email }).select('+password');
  // Mismo mensaje si el correo no existe o la contraseña falla: evita enumerar usuarios.
  if (!user || !(await user.comparePassword(password))) throw new ApiError(401, 'Credenciales inválidas');
  ok(res, { user, token: signToken(user) });
};

exports.me = async (req, res) => ok(res, { user: req.user });
