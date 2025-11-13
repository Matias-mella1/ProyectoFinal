// server/api/documentos/[id].put.ts
import { defineEventHandler, createError, getRouterParam, readBody } from 'h3'
import { prisma } from '../../utils/prisma'
import { Prisma } from '@prisma/client'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: 'ID inválido' })

  const b = await readBody<any>(event)
  const data: any = {}

  if ('nombre_archivo' in b) data.nombre_archivo = String(b.nombre_archivo).slice(0, 100)
  if ('ruta' in b) data.ruta = String(b.ruta).slice(0, 255)
  if ('fecha_caducidad' in b) data.fecha_caducidad = b.fecha_caducidad ? new Date(b.fecha_caducidad) : null
  if ('tamano' in b && b.tamano !== null && b.tamano !== '') {
    data.tamano = new Prisma.Decimal(Number(b.tamano).toFixed(2))
  }
  if ('id_tipo_documento' in b)   data.id_tipo_documento = Number(b.id_tipo_documento)
  if ('id_estado_documento' in b) data.id_estado_documento = Number(b.id_estado_documento)
  if ('id_usuario' in b)          data.id_usuario = b.id_usuario ?? null
  if ('id_bus' in b)              data.id_bus = b.id_bus ?? null
  if ('id_incidente' in b)        data.id_incidente = b.id_incidente ?? null
  if ('id_mantenimiento' in b)    data.id_mantenimiento = b.id_mantenimiento ?? null

  // Validación de categoría si cambia el tipo
  if ('id_tipo_documento' in b) {
    const tipo = await prisma.tipoDocumento.findUnique({
      where: { id_tipo_documento: Number(b.id_tipo_documento) },
      select: { categoria: true },
    })
    if (!tipo) throw createError({ statusCode: 400, statusMessage: 'Tipo de documento inválido' })

    switch (tipo.categoria) {
      case 'Vehículo':
        if (!('id_bus' in b) || b.id_bus == null) {
          throw createError({ statusCode: 400, statusMessage: 'id_bus es requerido para documentos de Vehículo' })
        }
        break
      case 'Conductor':
        if (!('id_usuario' in b) || b.id_usuario == null) {
          throw createError({ statusCode: 400, statusMessage: 'id_usuario es requerido para documentos de Conductor' })
        }
        break
      case 'Mantenimiento':
        if (!('id_mantenimiento' in b) || b.id_mantenimiento == null) {
          throw createError({ statusCode: 400, statusMessage: 'id_mantenimiento es requerido para documentos de Mantenimiento' })
        }
        break
      case 'Incidente':
        if (!('id_incidente' in b) || b.id_incidente == null) {
          throw createError({ statusCode: 400, statusMessage: 'id_incidente es requerido para documentos de Incidente' })
        }
        break
      default: break
    }
  }

  const doc = await prisma.documento.update({
    where: { id_documento: id },
    data,
    include: { tipo: true, estado: true },
  })

  return { ok: true, documento: doc }
})
