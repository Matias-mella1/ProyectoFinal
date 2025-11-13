// server/api/repuestos/[id].delete.ts
import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!id) throw createError({ statusCode: 400, message: 'ID inválido' })

  // Si hay FK en RepuestoMantenimiento, DB puede bloquear delete.
  // Puedes capturar P2003 para dar mensaje claro.
  try {
    await prisma.repuesto.delete({ where: { id_repuesto: id } })
  } catch (e:any) {
    // Prisma P2003: Foreign key constraint failed
    if (e?.code === 'P2003') {
      throw createError({ statusCode: 400, message: 'No se puede eliminar: el repuesto está asociado a mantenimientos.' })
    }
    throw e
  }
  return { ok: true }
})
