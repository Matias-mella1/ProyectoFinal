export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const page = Number(query.page ?? 1)
  const pageSize = Number(query.pageSize ?? 30)
  const skip = (page - 1) * pageSize

  const where: any = {}
  if (query.q)
    where.OR = [
      { titulo: { contains: query.q, mode: 'insensitive' } },
      { descripcion: { contains: query.q, mode: 'insensitive' } },
    ]
  if (query.id_estado_alerta) where.id_estado_alerta = Number(query.id_estado_alerta)
  if (query.id_tipo_alerta) where.id_tipo_alerta = Number(query.id_tipo_alerta)

  const [items, total] = await Promise.all([
    prisma.alerta.findMany({
      where,
      include: { estado: true, tipo: true, bus: true, usuario: true },
      orderBy: { fecha_creacion: 'desc' },
      skip,
      take: pageSize,
    }),
    prisma.alerta.count({ where }),
  ])

  return { items, total, page, pageSize }
})
