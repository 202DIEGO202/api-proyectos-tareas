// Convierte un usuario YA REGISTRADO en administrador.
// Uso:  node scripts/crear-admin.js correo@ejemplo.com
// En la VPS: docker compose exec api node scripts/crear-admin.js correo@ejemplo.com
// El rol admin nunca se asigna desde la API, para que nadie pueda auto-promoverse.
const mongoose = require('mongoose');
const config = require('../src/config/env');
const { connectDB } = require('../src/config/db');
const User = require('../src/models/User');

(async () => {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) {
    console.error('Uso: node scripts/crear-admin.js <correo>');
    process.exit(1);
  }
  await connectDB(config.mongoUri);
  const user = await User.findOneAndUpdate({ email }, { rol: 'admin' }, { new: true });
  console.log(user ? `${user.email} ahora es admin.` : `No existe un usuario con el correo ${email}. Regístralo primero.`);
  await mongoose.disconnect();
  process.exit(user ? 0 : 1);
})().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
