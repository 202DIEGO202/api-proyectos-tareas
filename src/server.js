const mongoose = require('mongoose');
const config = require('./config/env');
const { connectDB } = require('./config/db');
const app = require('./app');

(async () => {
  try {
    await connectDB(config.mongoUri);
    console.log('Conectado a MongoDB');
  } catch (err) {
    // Solo el mensaje: la URI (con credenciales) nunca se imprime.
    console.error('No se pudo conectar a MongoDB:', err.message);
    process.exit(1);
  }

  const server = app.listen(config.port, () => console.log(`API escuchando en el puerto ${config.port}`));

  // Apagado ordenado (docker stop envía SIGTERM).
  const shutdown = () => server.close(() => mongoose.disconnect().then(() => process.exit(0)));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
})();
