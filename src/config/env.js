// Carga y valida variables de entorno en un solo lugar.
require('dotenv').config({ quiet: true });

const required = ['MONGODB_URI', 'JWT_SECRET'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length && process.env.NODE_ENV !== 'test') {
  console.error(`Faltan variables de entorno: ${missing.join(', ')}`);
  process.exit(1);
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 3000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  // Lista separada por comas; vacía = solo clientes sin cabecera Origin (curl, Postman, apps).
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX, 10) || 100,
  authRateLimitMax: parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || 10,
  bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS, 10) || 12,
  // Número de proxies de confianza delante de la app (Nginx = 1).
  trustProxy: parseInt(process.env.TRUST_PROXY, 10) || 1,
};
