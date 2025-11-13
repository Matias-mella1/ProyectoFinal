export default defineEventHandler(async (event) => {
  const id = Number(event.context.params?.id)
  const body = await readBody(event)

  if (body.leer) {
    await prisma.alerta.update({
      where: { id_alerta: id },
      data: { id_estado_alerta: await getEstadoLeidaId() },
    })
  }

  return { ok: true }
})

async function getEstadoLeidaId() {
  const estado = await prisma.estadoAlerta.findFirst({
    where: { nombre_estado: { equals: 'leída', mode: 'insensitive' } },
  })
  if (estado) return estado.id_estado_alerta
  const creado = await prisma.estadoAlerta.create({ data: { nombre_estado: 'leída' } })
  return creado.id_estado_alerta
}
