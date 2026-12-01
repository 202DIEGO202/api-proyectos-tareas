const mongoose = require('mongoose');

const ESTADOS = ['pendiente', 'en_progreso', 'completada'];
const PRIORIDADES = ['baja', 'media', 'alta'];

const taskSchema = new mongoose.Schema(
  {
    titulo: { type: String, required: true, trim: true, maxlength: 150 },
    descripcion: { type: String, trim: true, maxlength: 2000, default: '' },
    estado: { type: String, enum: ESTADOS, default: 'pendiente' },
    prioridad: { type: String, enum: PRIORIDADES, default: 'media' },
    fechaLimite: { type: Date, default: null },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    // El dueño se guarda también en la tarea para filtrar por usuario
    // con una sola consulta, sin tener que cruzar con el proyecto.
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

taskSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Task', taskSchema);
module.exports.ESTADOS = ESTADOS;
module.exports.PRIORIDADES = PRIORIDADES;
