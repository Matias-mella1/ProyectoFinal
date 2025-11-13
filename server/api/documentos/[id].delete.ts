import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: 'ID inválido' })

  await prisma.documento.delete({ where: { id_documento: id } })
  return { ok: true }
})
