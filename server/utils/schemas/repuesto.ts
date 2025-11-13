import * as v from 'valibot'

// Helper: número a partir de string|number
const toNumber = v.pipe(
  v.union([v.string(), v.number()]),
  v.transform((x) => Number(x)),
  v.number() // valida que el resultado sea number (no NaN/Infinity)
)

// ================== CREATE ==================
export const CrearRepuestoDto = v.object({
  nombre: v.pipe(
    v.string('nombre es requerido'),
    v.minLength(2, 'nombre demasiado corto'),
    v.maxLength(100, 'nombre máximo 100')
  ),

  descripcion: v.optional(
    v.pipe(v.string(), v.maxLength(255))
  ),

  // costo >= 0
  costo: v.pipe(
    toNumber,
    v.minValue(0, 'costo debe ser >= 0')
  ),

  // ids requeridos (enteros válidos)
  id_estado_repuesto: v.pipe(
    toNumber,
    v.minValue(1, 'id_estado_repuesto inválido')
  ),
  id_tipo_repuesto: v.pipe(
    toNumber,
    v.minValue(1, 'id_tipo_repuesto inválido')
  ),
  id_proveedor: v.pipe(
    toNumber,
    v.minValue(1, 'id_proveedor inválido')
  ),
})

// ================== UPDATE (parcial) ==================
export const ActualizarRepuestoDto = v.partial(CrearRepuestoDto)

// ================== LIST QUERY ==================
export const ListaRepuestoQueryDto = v.object({
  page: v.optional(
    v.pipe(
      v.string(),
      v.transform((x) => Number(x)),
      v.number(),
      v.minValue(1, 'page >= 1')
    )
  ),

  pageSize: v.optional(
    v.pipe(
      v.string(),
      v.transform((x) => Number(x)),
      v.number(),
      v.minValue(1, 'pageSize >= 1'),
      v.maxValue(100, 'pageSize <= 100')
    )
  ),

  sortBy: v.optional(v.picklist(['nombre', 'costo', 'id_repuesto'] as const)),
  sortOrder: v.optional(v.picklist(['asc', 'desc'] as const)),

  q: v.optional(v.string()),

  id_estado_repuesto: v.optional(
    v.pipe(v.string(), v.transform(Number), v.number())
  ),
  id_tipo_repuesto: v.optional(
    v.pipe(v.string(), v.transform(Number), v.number())
  ),
  id_proveedor: v.optional(
    v.pipe(v.string(), v.transform(Number), v.number())
  ),
})
