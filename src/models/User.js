const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('../config/env');

const userSchema = new mongoose.Schema(
  {
    nombre: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    // select:false -> nunca se lee de la BD salvo que se pida explícitamente.
    password: { type: String, required: true, select: false },
    // Rol para autorización. El registro público siempre crea "user";
    // un admin se asigna con scripts/crear-admin.js, nunca desde la API.
    rol: { type: String, enum: ['user', 'admin'], default: 'user' },
  },
  { timestamps: true } // createdAt / updatedAt
);

// Hashea la contraseña solo cuando cambia.
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, config.bcryptRounds);
});

userSchema.methods.comparePassword = function comparePassword(plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    delete ret.password;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
