const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');
const config = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const openapi = require('../docs/openapi.json');

const app = express();

// Detrás de Nginx (HTTPS): confía en X-Forwarded-For/Proto del proxy
// para obtener la IP real (rate limit) y saber que la petición fue HTTPS.
app.set('trust proxy', config.trustProxy);
app.disable('x-powered-by');

app.use(helmet());
app.use(cors({
  // Solo los orígenes listados en CORS_ORIGINS; peticiones sin Origin (curl, Postman) pasan.
  origin: (origin, cb) => cb(null, !origin || config.corsOrigins.includes(origin)),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.rateLimitMax,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Demasiadas solicitudes, intenta más tarde' },
}));
app.use(express.json({ limit: '10kb' }));
// Log de accesos: método, ruta, estado y tiempo. Nunca cuerpos ni cabeceras Authorization.
if (config.nodeEnv !== 'test') app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));

app.use('/api/v1', routes);
// Swagger UI necesita scripts en línea: se relaja la CSP solo en esta ruta.
app.use('/api/docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(openapi));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
