// server/utils/schemas/proveedor-repuesto.ts
import * as v from 'valibot'

// ---------- Crear ----------
export const CrearProveedorDto = v.object({
  nombre: v.pipe(
    v.string('nombre es requerido'),
    v.minLength(1, 'nombre es requerido'),
    v.maxLength(100, 'máx 100 caracteres')
  ),
  direccion: v.optional(
    v.pipe(v.string('direccion debe ser texto'), v.maxLength(200, 'máx 200'))
  ),
  telefono: v.optional(
    v.pipe(v.string('telefono debe ser texto'), v.maxLength(20, 'máx 20'))
  ),
  email: v.optional(
    v.pipe(v.string('email debe ser texto'), v.maxLength(100, 'máx 100'))
  ),
})

// ---------- Actualizar (parcial) ----------
export const ActualizarProveedorDto = v.partial(CrearProveedorDto)

// ---------- Lista / Query ----------
export const ListaProveedorQueryDto = v.object({
  page: v.optional(
    v.pipe(
      v.string(),
      v.transform<string, number>((x) => Number(x)),
      v.check((n) => Number.isFinite(n), 'page debe ser número'),
      v.minValue(1, 'page >= 1')
    )
  ),
  pageSize: v.optional(
    v.pipe(
      v.string(),
      v.transform<string, number>((x) => Number(x)),
      v.check((n) => Number.isFinite(n), 'pageSize debe ser número'),
      v.minValue(1, 'pageSize >= 1'),
      v.maxValue(100, 'pageSize <= 100')
    )
  ),
  sortBy: v.optional(v.picklist(['id_proveedor', 'nombre'] as const)),
  sortOrder: v.optional(v.picklist(['asc', 'desc'] as const)),

  // filtros simples
  q: v.optional(v.pipe(v.string('q debe ser texto'), v.maxLength(200, 'máx 200'))),
  nombre: v.optional(v.string()),
  email: v.optional(v.string()),
  telefono: v.optional(v.string()),
})
