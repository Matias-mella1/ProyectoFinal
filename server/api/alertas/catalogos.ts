export default defineEventHandler(async () => {
  const estados = await prisma.estadoAlerta.findMany({
    select: { id_estado_alerta: true, nombre_estado: true },
  })
  const tipos = await prisma.tipoAlerta.findMany({
    select: { id_tipo_alerta: true, nombre_tipo: true, categoria: true },
  })

  return {
    estados: estados.map((e) => ({ id: e.id_estado_alerta, nombre: e.nombre_estado })),
    tipos: tipos.map((t) => ({ id: t.id_tipo_alerta, nombre: t.nombre_tipo, categoria: t.categoria })),
  }
})
