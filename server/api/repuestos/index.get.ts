// server/api/repuestos/index.get.ts
import { prisma } from '../../utils/prisma'


export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')

  const rawQuery = getQuery(event)
  // Si no usas valibot, comenta las 4 líneas siguientes y usa rawQuery directo.
  // const parsed = safeParse(RepuestoListaQueryDto, rawQuery)
  // if (!parsed.success) throw createError({ statusCode: 400, message: parsed.issues?.[0]?.message || 'Parámetros inválidos' })
  // const q = parsed.output
  const q = rawQuery as any

  // paginación simple
  const page = Number(q.page ?? 1)
  const pageSize = Number(q.pageSize ?? 100)
  const skip = (page - 1) * pageSize
  const take = pageSize

  // filtros
  const where:any = {}
  if (q.q) {
    where.OR = [
      { nombre: { contains: String(q.q), mode: 'insensitive' } },
      { descripcion: { contains: String(q.q), mode: 'insensitive' } },
      { proveedor: { nombre: { contains: String(q.q), mode: 'insensitive' } } },
      { tipo: { nombre_tipo: { contains: String(q.q), mode: 'insensitive' } } },
      { estado: { nombre_estado: { contains: String(q.q), mode: 'insensitive' } } },
    ]
  }
  if (q.id_estado_repuesto) where.id_estado_repuesto = Number(q.id_estado_repuesto)
  if (q.id_tipo_repuesto) where.id_tipo_repuesto = Number(q.id_tipo_repuesto)
  if (q.id_proveedor) where.id_proveedor = Number(q.id_proveedor)

  const costoWhere:any = {}
  if (q.costoMin !== undefined && q.costoMin !== '') costoWhere.gte = Number(q.costoMin)
  if (q.costoMax !== undefined && q.costoMax !== '') costoWhere.lte = Number(q.costoMax)
  if (Object.keys(costoWhere).length) where.costo = costoWhere

  const sortBy = (q.sortBy as string) || 'id_repuesto'
  const sortOrder = (q.sortOrder as 'asc'|'desc') || 'desc'

  const [total, rows] = await Promise.all([
    prisma.repuesto.count({ where }),
    prisma.repuesto.findMany({
      where,
      include: {
        estado: true,
        tipo: true,
        proveedor: true,
      },
      orderBy: { [sortBy]: sortOrder },
      skip, take,
    })
  ])

  const items = rows.map(r => ({
    id: r.id_repuesto,
    nombre: r.nombre,
    descripcion: r.descripcion ?? '',
    costo: Number(r.costo),

    id_estado_repuesto: r.id_estado_repuesto,
    estado: r.estado?.nombre_estado ?? '',

    id_tipo_repuesto: r.id_tipo_repuesto,
    tipo: r.tipo?.nombre_tipo ?? '',

    id_proveedor: r.id_proveedor,
    proveedor: r.proveedor?.nombre ?? '',
  }))

  return {
    meta: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    items,
  }
})
