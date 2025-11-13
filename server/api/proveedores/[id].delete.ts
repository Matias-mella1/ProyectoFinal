// server/api/proveedores/[id].delete.ts
import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, message: 'ID inválido' })
  }

  await prisma.proveedorRepuesto.delete({ where: { id_proveedor: id } })
  return { ok: true }
})
