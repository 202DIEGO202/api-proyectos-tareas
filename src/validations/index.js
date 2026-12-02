// Esquemas de validación con Zod.
// z.object() descarta por defecto los campos no declarados (p. ej. "owner", "rol" o "$where"),
// así nunca llegan a MongoDB datos que el cliente no debería controlar.
const { z } = require('zod');

// Mensajes de error por defecto de Zod en español.
z.config(z.locales.es());
const Project = require('../models/Project');
const Task = require('../models/Task');

const objectId = z.string({ error: (iss) => (iss.input === undefined ? 'Obligatorio' : 'Debe ser un texto') }).regex(/^[a-f\d]{24}$/i, 'Identificador inválido');
const idParam = z.object({ id: objectId });

// Paginación: los query params llegan como texto; coerce los convierte a número.
const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

// Fecha "AAAA-MM-DD" o ISO completa; null la borra.
const fecha = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), 'Fecha inválida (usa AAAA-MM-DD)')
  .transform((s) => new Date(s))
  .nullable();

// Al editar (PUT/PATCH) todos los campos son opcionales, pero se exige al menos uno.
const alMenosUno = (schema) =>
  schema.partial().refine((o) => Object.keys(o).length > 0, 'Envía al menos un campo para actualizar');

// ---------- Auth ----------
const auth = {
  register: {
    body: z.object({
      nombre: z.string().trim().min(2, 'Mínimo 2 caracteres').max(80),
      email: z.string().trim().toLowerCase().email('Correo inválido').max(120),
      // bcrypt solo usa los primeros 72 bytes, por eso el máximo.
      password: z
        .string()
        .min(8, 'Mínimo 8 caracteres')
        .max(72)
        .regex(/[A-Za-z]/, 'Debe incluir al menos una letra')
        .regex(/\d/, 'Debe incluir al menos un número'),
    }),
  },
  login: {
    body: z.object({
      email: z.string().trim().toLowerCase().email('Correo inválido'),
      password: z.string().min(1, 'Obligatorio').max(72),
    }),
  },
};

// ---------- Proyectos ----------
const projectFields = z.object({
  nombre: z.string().trim().min(1, 'Obligatorio').max(120),
  descripcion: z.string().trim().max(2000).optional(),
  estado: z.enum(Project.ESTADOS).optional(),
});
const project = {
  create: { body: projectFields },
  update: { params: idParam, body: alMenosUno(projectFields) },
  byId: { params: idParam },
  list: { query: z.object({ ...pagination, estado: z.enum(Project.ESTADOS).optional() }) },
};

// ---------- Tareas ----------
const taskFields = z.object({
  titulo: z.string().trim().min(1, 'Obligatorio').max(150),
  descripcion: z.string().trim().max(2000).optional(),
  estado: z.enum(Task.ESTADOS).optional(),
  prioridad: z.enum(Task.PRIORIDADES).optional(),
  fechaLimite: fecha.optional(),
  project: objectId,
});
const taskFilters = {
  ...pagination,
  estado: z.enum(Task.ESTADOS).optional(),
  prioridad: z.enum(Task.PRIORIDADES).optional(),
};
const task = {
  create: { body: taskFields },
  update: { params: idParam, body: alMenosUno(taskFields) },
  byId: { params: idParam },
  list: { query: z.object({ ...taskFilters, project: objectId.optional() }) },
  byProject: { params: idParam, query: z.object(taskFilters) },
};

module.exports = { auth, project, task };
