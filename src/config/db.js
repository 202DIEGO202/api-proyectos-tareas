const mongoose = require('mongoose');

// strictQuery: ignora en los filtros campos que no existen en el esquema.
mongoose.set('strictQuery', true);
// sanitizeFilter: envuelve objetos con operadores ($gt, $ne...) en $eq,
// segunda barrera contra inyección NoSQL además de la validación con Joi.
mongoose.set('sanitizeFilter', true);

async function connectDB(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  return mongoose.connection;
}

module.exports = { connectDB };
