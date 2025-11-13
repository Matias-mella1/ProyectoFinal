// lib/alertas.ts
import { addDays, startOfDay, endOfDay } from 'date-fns'
import { prisma } from '../utils/prisma'
import { sendAlertEmail } from '../utils/email'

function ymd(d?: Date | string | null): string | null {
  if (!d) return null
  const dt = new Date(d)
  return Number.isNaN(+dt) ? null : dt.toISOString().slice(0, 10)
}
function labelBus(b?: { patente?: string | null; id_bus: number } | null) {
  return b?.patente?.trim() ? b!.patente! : (b ? `#${b.id_bus}` : '—')
}
function userEmail(u: any): string | null {
  if (!u) return null
  const raw = (u.email ?? u.correo ?? u.mail ?? '').toString().trim()
  return raw.length ? raw : null
}

// helpers getEstadoId / getTipoId idénticos a los tuyos (con @unique ya no duplica)
async function getEstadoId(nombre: string) {
  const e = await prisma.estadoAlerta.findFirst({
    where: { nombre_estado: { equals: nombre, mode: 'insensitive' } },
    select: { id_estado_alerta: true },
  })
  if (e) return e.id_estado_alerta
  const created = await prisma.estadoAlerta.create({ data: { nombre_estado: nombre } })
  return created.id_estado_alerta
}
async function getTipoId(nombre: string, categoria?: string) {
  const t = await prisma.tipoAlerta.findFirst({
    where: { nombre_tipo: { equals: nombre, mode: 'insensitive' } },
    select: { id_tipo_alerta: true },
  })
  if (t) return t.id_tipo_alerta
  const created = await prisma.tipoAlerta.create({ data: { nombre_tipo: nombre, categoria } })
  return created.id_tipo_alerta
}

// (opcional) si te quieres quedar también con la verificación por día:
async function yaExisteHoyPorBus(id_tipo_alerta: number, id_bus: number, refDate?: Date) {
  const dia = refDate ?? new Date()
  const found = await prisma.alerta.findFirst({
    where: {
      id_tipo_alerta,
      id_bus,
      fecha_creacion: { gte: startOfDay(dia), lte: endOfDay(dia) },
    },
    select: { id_alerta: true },
  })
  return Boolean(found)
}

export async function generarAlertas({ diasVentana = 30 }: { diasVentana?: number } = {}) {
  const ESTADO_PENDIENTE = await getEstadoId('pendiente')
  const TIPO_DOC_CADUCA  = await getTipoId('documento_caduca', 'Documento')
  const TIPO_EXTINTOR    = await getTipoId('extintor_caduca', 'Seguridad')
  const TIPO_REV_TEC     = await getTipoId('revision_tecnica_caduca', 'Vehiculo')
  const TIPO_INC_PEND    = await getTipoId('incidente_pendiente', 'Incidente')

  const hoy = new Date()
  const limite = addDays(hoy, diasVentana)
  const adminMail = (process.env.ALERTS_FALLBACK_TO ?? '').trim()

  // 1) Documentos por caducar
  const docs = await prisma.documento.findMany({
    where: { fecha_caducidad: { gte: hoy, lte: limite } },
    include: {
      tipo: true,
      bus: { select: { id_bus: true, patente: true } },
      usuario: { select: { id_usuario: true, nombre: true, email: true } },
    },
  })

  for (const d of docs) {
    const vence = ymd(d.fecha_caducidad) ?? ymd(hoy)!
    const dedup_key = `doc_caduca|doc:${d.id_documento}|${vence}`  // 🔐 clave única

    // create con dedup_key única
    try {
      const alerta = await prisma.alerta.create({
        data: {
          dedup_key,
          titulo: `Documento por caducar: ${d.nombre_archivo}`,
          descripcion: [
            d.tipo?.nombre_tipo && `Tipo: ${d.tipo.nombre_tipo}`,
            d.bus && `Bus: ${labelBus(d.bus)}`,
            d.usuario && `Usuario: ${d.usuario.nombre ?? d.usuario.id_usuario}`,
            d.fecha_caducidad && `Vence: ${vence}`,
          ].filter(Boolean).join(' · ') || null,
          prioridad: 'media',
          id_estado_alerta: ESTADO_PENDIENTE,
          id_tipo_alerta: TIPO_DOC_CADUCA,
          id_documento: d.id_documento,
          id_bus: d.id_bus ?? null,
          id_usuario: d.id_usuario ?? null,
        },
      })

      const destinos: string[] = []
      const uMail = userEmail(d.usuario)
      if (uMail) destinos.push(uMail)
      if (!uMail && adminMail) destinos.push(adminMail)
      if (destinos.length) {
        await sendAlertEmail({
          to: destinos,
          subject: `⚠️ Documento por vencer: ${d.nombre_archivo}`,
          title: 'Documento próximo a caducar',
          message: `
            El documento <b>${d.nombre_archivo}</b> (${d.tipo?.nombre_tipo || 'Tipo desconocido'})
            caduca el <b>${vence}</b>.<br/>
            ${d.bus ? `Bus: <b>${labelBus(d.bus)}</b><br/>` : ''}
            ID Alerta: <code>${alerta.id_alerta}</code>
          `,
        })
      }
    } catch (e:any) {
      // si es conflicto por unique (P2002 en Prisma), ignorar
      if (e?.code !== 'P2002') throw e
    }
  }

  // 2) Extintor por caducar desde Bus.fecha_extintor
  const busesExtintor = await prisma.bus.findMany({
    where: { fecha_extintor: { gte: hoy, lte: limite } },
    select: { id_bus: true, patente: true, fecha_extintor: true },
  })

  for (const b of busesExtintor) {
    const vence = ymd(b.fecha_extintor) ?? ymd(hoy)!
    const dedup_key = `extintor|bus:${b.id_bus}|${vence}`  // 🔐 clave única

    try {
      const alerta = await prisma.alerta.create({
        data: {
          dedup_key,
          titulo: `Extintor por vencer — Bus ${labelBus(b)}`,
          descripcion: `Bus: ${labelBus(b)} · Vence: ${vence}`,
          prioridad: 'alta',
          id_estado_alerta: ESTADO_PENDIENTE,
          id_tipo_alerta: TIPO_EXTINTOR,
          id_bus: b.id_bus,
        },
      })

      if (adminMail) {
        await sendAlertEmail({
          to: adminMail,
          subject: `🔥 Extintor por vencer — Bus ${labelBus(b)}`,
          title: 'Extintor próximo a caducar',
          message: `
            Bus: <b>${labelBus(b)}</b><br/>
            Vence: <b>${vence}</b><br/>
            ID Alerta: <code>${alerta.id_alerta}</code>
          `,
        })
      }
    } catch (e:any) {
      if (e?.code !== 'P2002') throw e
    }
  }

  // 3) Revisión técnica por vencer desde Bus.fecha_revision_tecnica
  const busesRev = await prisma.bus.findMany({
    where: { fecha_revision_tecnica: { gte: hoy, lte: limite } },
    select: { id_bus: true, patente: true, fecha_revision_tecnica: true },
  })

  for (const b of busesRev) {
    const vence = ymd(b.fecha_revision_tecnica) ?? ymd(hoy)!
    const dedup_key = `rev_tecnica|bus:${b.id_bus}|${vence}`  // 🔐 clave única

    try {
      const alerta = await prisma.alerta.create({
        data: {
          dedup_key,
          titulo: `Revisión técnica por vencer — Bus ${labelBus(b)}`,
          descripcion: `Bus: ${labelBus(b)} · Vence: ${vence}`,
          prioridad: 'media',
          id_estado_alerta: ESTADO_PENDIENTE,
          id_tipo_alerta: TIPO_REV_TEC,
          id_bus: b.id_bus,
        },
      })

      if (adminMail) {
        await sendAlertEmail({
          to: adminMail,
          subject: `🔧 Revisión técnica por vencer — Bus ${labelBus(b)}`,
          title: 'Revisión técnica próxima a caducar',
          message: `
            Bus: <b>${labelBus(b)}</b><br/>
            Vence: <b>${vence}</b><br/>
            ID Alerta: <code>${alerta.id_alerta}</code>
          `,
        })
      }
    } catch (e:any) {
      if (e?.code !== 'P2002') throw e
    }
  }

  // 4) Incidentes abiertos > 7 días
  const hace7 = addDays(hoy, -7)
  const incs = await prisma.incidente.findMany({
    where: {
      fecha: { lte: hace7 },
      estado: { // depende de tu relación real
        is: { nombre_estado: { equals: 'abierto', mode: 'insensitive' } },
      },
    },
    include: {
      bus: { select: { id_bus: true, patente: true } },
      usuario: { select: { id_usuario: true, nombre: true, email: true } },
    },
  })

  for (const i of incs) {
    const hoyStr = ymd(hoy)!
    const dedup_key = `inc_pend|inc:${i.id_incidente}|${hoyStr}` // una por día

    try {
      const alerta = await prisma.alerta.create({
        data: {
          dedup_key,
          titulo: `Incidente abierto sin cierre #${i.id_incidente}`,
          descripcion: [
            i.fecha && `Desde: ${ymd(i.fecha)}`,
            i.bus && `Bus: ${labelBus(i.bus)}`,
            i.usuario && `Usuario: ${i.usuario.nombre ?? i.usuario.id_usuario}`,
          ].filter(Boolean).join(' · ') || null,
          prioridad: 'media',
          id_estado_alerta: ESTADO_PENDIENTE,
          id_tipo_alerta: TIPO_INC_PEND,
          id_incidente: i.id_incidente,
          id_bus: i.id_bus ?? null,
          id_usuario: i.id_usuario ?? null,
        },
      })

      if (adminMail) {
        await sendAlertEmail({
          to: adminMail,
          subject: `🚨 Incidente sin cierre #${i.id_incidente}`,
          title: 'Incidente abierto pendiente',
          message: `
            ${i.bus ? `Bus: <b>${labelBus(i.bus)}</b><br/>` : ''}
            Desde: <b>${ymd(i.fecha) ?? '—'}</b><br/>
            ${i.usuario ? `Usuario: <b>${i.usuario.nombre ?? i.usuario.id_usuario}</b><br/>` : ''}
            ID Alerta: <code>${alerta.id_alerta}</code>
          `,
        })
      }
    } catch (e:any) {
      if (e?.code !== 'P2002') throw e
    }
  }
}

// inmediata al crear incidente (si ya la tienes, añade dedup igual)
export async function generarAlertaIncidenteInmediata(id_incidente: number) {
  const ESTADO_PENDIENTE = await getEstadoId('pendiente')
  const TIPO_INC_NUEVO   = await getTipoId('incidente_nuevo', 'Incidente')
  const adminMail        = (process.env.ALERTS_FALLBACK_TO ?? '').trim()

  const inc = await prisma.incidente.findUnique({
    where: { id_incidente },
    include: {
      bus: { select: { id_bus: true, patente: true } },
      usuario: { select: { id_usuario: true, nombre: true, email: true } },
      estado: true,
      tipo: true,
    },
  })
  if (!inc) return

  const clave = `inc_nuevo|${inc.id_incidente}` // una sola vez por incidente
  try {
    const alerta = await prisma.alerta.create({
      data: {
        dedup_key: clave,
        titulo: `Incidente registrado #${inc.id_incidente}`,
        descripcion: [
          `Tipo: ${inc.tipo?.nombre_tipo || 'Incidente'}`,
          inc.bus && `Bus: ${labelBus(inc.bus)}`,
          inc.usuario && `Usuario: ${inc.usuario.nombre ?? inc.usuario.id_usuario}`,
          inc.fecha && `Fecha: ${ymd(inc.fecha)}`,
          inc.urgencia && `Urgencia: ${inc.urgencia}`,
          inc.ubicacion && `Ubicación: ${inc.ubicacion}`,
        ].filter(Boolean).join(' · ') || inc.descripcion || null,
        prioridad: 'alta',
        id_estado_alerta: ESTADO_PENDIENTE,
        id_tipo_alerta: TIPO_INC_NUEVO,
        id_incidente: inc.id_incidente,
        id_bus: inc.id_bus ?? null,
        id_usuario: inc.id_usuario ?? null,
      },
    })

    const destinos: string[] = []
    const uMail = userEmail(inc.usuario)
    if (uMail) destinos.push(uMail)
    if (adminMail) destinos.push(adminMail)

    if (destinos.length) {
      await sendAlertEmail({
        to: destinos,
        subject: `🚨 Nuevo incidente #${inc.id_incidente}`,
        title: 'Se ha registrado un nuevo incidente',
        message: `
          <b>Incidente #${inc.id_incidente}</b><br/>
          Tipo: <b>${inc.tipo?.nombre_tipo || 'Incidente'}</b><br/>
          Estado: <b>${inc.estado?.nombre_estado || '—'}</b><br/>
          Bus: <b>${inc.bus ? labelBus(inc.bus) : '—'}</b><br/>
          Fecha: <b>${ymd(inc.fecha) ?? '—'}</b><br/>
          Urgencia: <b>${inc.urgencia ?? '—'}</b><br/>
          ${inc.ubicacion ? `Ubicación: <b>${inc.ubicacion}</b><br/>` : ''}
          ${inc.descripcion ? `<br/>Descripción:<br/>${inc.descripcion}<br/>` : ''}
          <br/>ID Alerta: <code>${alerta.id_alerta}</code>
        `,
      })
    }
  } catch (e:any) {
    if (e?.code !== 'P2002') throw e
  }
}
