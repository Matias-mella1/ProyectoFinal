import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = Number(event.context.params?.id)
  await prisma.alerta.delete({ where: { id_alerta: id } })
  return { ok: true }
})
