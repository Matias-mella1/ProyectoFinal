// server/api/documentos/index.get.ts
import { defineEventHandler, getQuery } from 'h3'
import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const q = getQuery(event)

  // 🔹 Normaliza entradas
  const queryText = q.q ? String(q.q).trim() : ''
  const idTipo    = q.id_tipo_documento   !== undefined && q.id_tipo_documento !== ''   ? Number(q.id_tipo_documento)   : undefined
  const idEstado  = q.id_estado_documento !== undefined && q.id_estado_documento !== '' ? Number(q.id_estado_documento) : undefined
  const categoria = q.categoria ? String(q.categoria).trim() : undefined

  const page      = Number(q.page ?? 1)
  const pageSize  = Math.min(Number(q.pageSize ?? q.limit ?? 15), 100)
  const skip      = (page - 1) * pageSize

  const sortBy    = String(q.sortBy ?? 'fecha_creacion')
  const sortOrder = (String(q.sortOrder ?? 'desc').toLowerCase() === 'asc') ? 'asc' : 'desc'

  const where: any = {}

  if (queryText) {
    where.OR = [
      { nombre_archivo: { contains: queryText, mode: 'insensitive' } },
      { ruta:           { contains: queryText, mode: 'insensitive' } },
    ]
  }

  if (typeof idTipo === 'number' && !Number.isNaN(idTipo)) {
    where.id_tipo_documento = idTipo
  }

  if (typeof idEstado === 'number' && !Number.isNaN(idEstado)) {
    where.id_estado_documento = idEstado
  }

  // 🔹 Filtro correcto por relación 1:1
  if (categoria) {
    where.tipo = { is: { categoria } }
  }

  // 🔹 Ejecuta consulta paginada
  const [items, total] = await Promise.all([
    prisma.documento.findMany({
      where,
      include: { tipo: true, estado: true },
      orderBy: { [sortBy]: sortOrder as any },
      skip,
      take: pageSize,
    }),
    prisma.documento.count({ where }),
  ])

  return {
    items: items.map(r => ({
      ...r,
      tamano: r.tamano == null ? null : Number(r.tamano),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  }
})
