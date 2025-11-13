import { defineEventHandler, createError } from 'h3'
import { prisma } from '../../utils/prisma'

export default defineEventHandler(async () => {
  try {
    const [tipos, estados, buses, usuarios] = await Promise.all([
      prisma.tipoDocumento.findMany({
        orderBy: { nombre_tipo: 'asc' },
        select: { id_tipo_documento: true, nombre_tipo: true, categoria: true },
      }),
      prisma.estadoDocumento.findMany({
        orderBy: { nombre_estado: 'asc' },
        select: { id_estado_documento: true, nombre_estado: true },
      }),
      prisma.bus.findMany({
        orderBy: { id_bus: 'asc' },
        select: { id_bus: true, patente: true },
      }),
      prisma.usuario.findMany({
        orderBy: { id_usuario: 'asc' },
        select: { id_usuario: true, nombre: true, apellido: true },
      }),
    ])

    // Mapea a un formato simple para el front
    const busesMap = buses.map(b => ({
      id: b.id_bus,
      label: b.patente ?? `Bus #${b.id_bus}`,
    }))
    const usuariosMap = usuarios.map(u => ({
      id: u.id_usuario,
      label: [u.nombre, u.apellido].filter(Boolean).join(' ') || `Usuario #${u.id_usuario}`,
    }))

    return { tipos, estados, buses: busesMap, usuarios: usuariosMap }
  } catch (e:any) {
    throw createError({ statusCode: 500, statusMessage: e?.message || 'Error consultando catálogos' })
  }
})
