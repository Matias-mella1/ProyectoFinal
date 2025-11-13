import * as v from 'valibot'

export const CrearAlertaDto = v.object({
  titulo: v.pipe(v.string('titulo es requerido'), v.minLength(1), v.maxLength(100)),
  descripcion: v.optional(v.pipe(v.string(), v.maxLength(10000))),
  prioridad: v.optional(v.picklist(['BAJA','MEDIA','ALTA','CRITICA'] as const)),
  id_tipo_alerta: v.number('id_tipo_alerta es requerido'),
  id_estado_alerta: v.optional(v.number()),
  id_usuario: v.optional(v.number()),
  id_documento: v.optional(v.number()),
  id_bus: v.optional(v.number()),
  id_mantenimiento: v.optional(v.number()),
  id_incidente: v.optional(v.number()),
})

export const ActualizarAlertaDto = v.partial(CrearAlertaDto)

export const ListaAlertasQueryDto = v.object({
  page: v.optional(v.pipe(v.string(), v.transform((x)=>Number(x)), v.number(), v.minValue(1))),
  pageSize: v.optional(v.pipe(v.string(), v.transform((x)=>Number(x)), v.number(), v.minValue(1), v.maxValue(200))),
  sortBy: v.optional(v.picklist(['fecha_creacion','prioridad','id_alerta'] as const)),
  sortOrder: v.optional(v.picklist(['asc','desc'] as const)),
  q: v.optional(v.pipe(v.string(), v.maxLength(200))),
  prioridad: v.optional(v.picklist(['BAJA','MEDIA','ALTA','CRITICA'] as const)),
  id_estado_alerta: v.optional(v.pipe(v.string(), v.transform((x)=>Number(x)), v.number())),
  id_tipo_alerta: v.optional(v.pipe(v.string(), v.transform((x)=>Number(x)), v.number())),
})
