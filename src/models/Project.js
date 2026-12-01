const mongoose = require('mongoose');

const ESTADOS = ['activo', 'pausado', 'completado', 'archivado'];

const projectSchema = new mongoose.Schema(
  {
    nombre: { type: String, required: true, trim: true, maxlength: 120 },
    descripcion: { type: String, trim: true, maxlength: 2000, default: '' },
    estado: { type: String, enum: ESTADOS, default: 'activo' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

projectSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Project', projectSchema);
module.exports.ESTADOS = ESTADOS;
