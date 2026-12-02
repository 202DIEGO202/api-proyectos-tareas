// Datos de ejemplo para una demostración. Uso: npm run seed
// Crea (o reinicia) el usuario demo@example.com con dos proyectos y varias tareas.
const mongoose = require('mongoose');
const config = require('../src/config/env');
const { connectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Project = require('../src/models/Project');
const Task = require('../src/models/Task');

const DEMO_EMAIL = 'demo@example.com';
// Contraseña solo de demostración; cámbiala con SEED_PASSWORD si la BD es accesible por otros.
const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'Demo12345';

(async () => {
  await connectDB(config.mongoUri);

  const old = await User.findOne({ email: DEMO_EMAIL });
  if (old) {
    await Task.deleteMany({ owner: old._id });
    await Project.deleteMany({ owner: old._id });
    await old.deleteOne();
  }

  const user = await User.create({ nombre: 'Usuario Demo', email: DEMO_EMAIL, password: DEMO_PASSWORD });
  const [web, app] = await Project.create([
    { nombre: 'Rediseño del sitio web', descripcion: 'Nueva imagen y contenido', owner: user._id },
    { nombre: 'App móvil', descripcion: 'Versión 1.0 para Android e iOS', estado: 'pausado', owner: user._id },
  ]);
  await Task.create([
    { titulo: 'Definir paleta de colores', prioridad: 'media', estado: 'completada', project: web._id, owner: user._id },
    { titulo: 'Maquetar página de inicio', prioridad: 'alta', estado: 'en_progreso', fechaLimite: '2026-12-15', project: web._id, owner: user._id },
    { titulo: 'Redactar sección "Nosotros"', prioridad: 'baja', project: web._id, owner: user._id },
    { titulo: 'Diseñar pantallas de login', prioridad: 'alta', fechaLimite: '2027-01-10', project: app._id, owner: user._id },
  ]);

  // Administrador de demostración (solo si se define SEED_ADMIN_PASSWORD, para no dejar claves fijas).
  if (process.env.SEED_ADMIN_PASSWORD) {
    await User.deleteOne({ email: 'admin@example.com' });
    await User.create({ nombre: 'Administrador', email: 'admin@example.com', password: process.env.SEED_ADMIN_PASSWORD, rol: 'admin' });
    console.log('Admin creado: admin@example.com');
  }

  console.log(`Datos de ejemplo creados. Usuario: ${DEMO_EMAIL}`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error('Error al sembrar datos:', err.message);
  process.exit(1);
});
