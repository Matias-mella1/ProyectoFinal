// server/api/reportes/flota.get.ts
import { defineEventHandler, sendStream } from 'h3'
import { prisma } from '../../utils/prisma'
import PDFDocument from 'pdfkit'
import { PassThrough } from 'stream'
import { join } from 'path'

type TopIncidenteBus = { id_bus: number; patente: string; cantidad: number }

const fmtDate = (v: Date | string | null) => {
  if (!v) return '—'
  const d = v instanceof Date ? v : new Date(v)
  if (isNaN(d.getTime())) return '—'
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  return `${day}-${month}-${year}`
}

const fmtDateTimeNow = () => {
  const d = new Date()
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')
  return `${day}-${month}-${year} ${hours}:${minutes}`
}

const colors = {
  primary: '#2563eb',
  primaryLight: '#e5edff',
  danger: '#b91c1c',
  dark: '#111827',
  medium: '#6b7280',
  light: '#f9fafb',
  border: '#e5e7eb',
}

// Título de sección con línea azul
function addSectionTitle(doc: PDFKit.PDFDocument, title: string) {
  doc.moveDown(0.8)
  const x = doc.page.margins.left
  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .fillColor(colors.dark)
    .text(title, x)

  const y = doc.y + 2
  doc
    .moveTo(x, y)
    .lineTo(doc.page.width - doc.page.margins.right, y)
    .lineWidth(1)
    .strokeColor(colors.primary)
    .stroke()

  doc.moveDown(0.6)
  doc.fillColor(colors.dark)
}

// Panel de resumen (caja suave con borde)
function addSummaryPanel(
  doc: PDFKit.PDFDocument,
  rows: Array<{ label: string; value: string | number; highlight?: boolean }>,
) {
  const x = doc.page.margins.left
  const y = doc.y
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right
  const lineHeight = 18
  const padding = 10
  const height = padding * 2 + rows.length * lineHeight

  // Fondo
  doc
    .roundedRect(x, y, width, height, 8)
    .fillAndStroke(colors.light, colors.border)

  let currentY = y + padding

  rows.forEach((row) => {
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(colors.medium)
      .text(`${row.label}:`, x + padding, currentY, { continued: true })

    doc
      .font('Helvetica-Bold')
      .fillColor(row.highlight ? colors.danger : colors.dark)
      .text(` ${row.value}`)

    currentY += lineHeight
  })

  doc.y = y + height + 10
}

// Bullet simple
function addBullet(doc: PDFKit.PDFDocument, text: string) {
  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor(colors.dark)
    .text(`• ${text}`, {
      width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
    })
}

export default defineEventHandler(async (event) => {
  try {
    const hoy = new Date()
    const hace30 = new Date()
    hace30.setDate(hoy.getDate() - 30)

    const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
    const dentro30 = new Date()
    dentro30.setDate(hoy.getDate() + 30)

    const [
      totalBuses,
      busesPorEstado,
      kmStats,
      mantPorEstado,
      incidentesRecientes,
      alertasActivas,
      docsPorVencer,
      mantUltimoMes,
      incidentesUltimos30,
      rawTopIncidentesPorBus,
      busesRevisionVencida,
      busesExtintorVigente,
    ] = await Promise.all([
      prisma.bus.count(),

      prisma.bus
        .groupBy({
          by: ['id_estado_bus'],
          _count: { id_bus: true },
        })
        .then(async (rows) => {
          if (!rows.length) return []
          const estados = await prisma.estadoBus.findMany({
            where: { id_estado_bus: { in: rows.map((r) => r.id_estado_bus) } },
          })
          const map = new Map(estados.map((e) => [e.id_estado_bus, e.nombre_estado]))
          return rows.map((r) => ({
            estado: map.get(r.id_estado_bus) || `Estado ${r.id_estado_bus}`,
            cantidad: r._count.id_bus,
          }))
        }),

      prisma.bus.aggregate({
        _avg: { kilometraje: true },
        _max: { kilometraje: true },
      }),

      prisma.mantenimiento
        .groupBy({
          by: ['id_estado_mantenimiento'],
          _count: { id_mantenimiento: true },
        })
        .then(async (rows) => {
          if (!rows.length) return []
          const estados = await prisma.estadoMantenimiento.findMany({
            where: {
              id_estado_mantenimiento: { in: rows.map((r) => r.id_estado_mantenimiento) },
            },
          })
          const map = new Map(
            estados.map((e) => [e.id_estado_mantenimiento, e.nombre_estado]),
          )
          return rows.map((r) => ({
            estado:
              map.get(r.id_estado_mantenimiento) ||
              `Estado ${r.id_estado_mantenimiento}`,
            cantidad: r._count.id_mantenimiento,
          }))
        }),

      prisma.incidente.findMany({
        where: { fecha: { gte: hace30 } },
        orderBy: { fecha: 'desc' },
        take: 10,
        include: {
          bus: true,
          estado: true,
          tipo: true,
        },
      }),

      prisma.alerta.findMany({
        where: {
          estado: {
            nombre_estado: { in: ['ABIERTA', 'PENDIENTE'] },
          },
        },
        orderBy: { fecha_creacion: 'desc' },
        take: 10,
        include: {
          bus: true,
          tipo: true,
          estado: true,
        },
      }),

      prisma.documento.findMany({
        where: {
          fecha_caducidad: {
            gte: hoy,
            lte: dentro30,
          },
          bus: { isNot: null },
        },
        orderBy: { fecha_caducidad: 'asc' },
        take: 10,
        include: {
          bus: true,
          tipo: true,
          estado: true,
        },
      }),

      prisma.mantenimiento.count({
        where: { fecha: { gte: primerDiaMes } },
      }),

      prisma.incidente.count({
        where: { fecha: { gte: hace30 } },
      }),

      prisma.incidente
        .groupBy({
          by: ['id_bus'],
          where: { fecha: { gte: hace30 } },
          _count: { id_incidente: true },
        })
        .then(async (rows) => {
          if (!rows.length) return []
          rows.sort((a, b) => b._count.id_incidente - a._count.id_incidente)
          const top = rows.slice(0, 5)
          const idsBus = top.map((t) => t.id_bus)
          const buses = await prisma.bus.findMany({
            where: { id_bus: { in: idsBus } },
          })
          const map = new Map(buses.map((b) => [b.id_bus, b.patente]))
          return top.map((t) => ({
            id_bus: t.id_bus,
            patente: map.get(t.id_bus) || `Bus ${t.id_bus}`,
            cantidad: t._count.id_incidente,
          }))
        }),

      prisma.bus.count({
        where: {
          OR: [
            { fecha_revision_tecnica: null },
            { fecha_revision_tecnica: { lt: hoy } },
          ],
        },
      }),

      prisma.bus.count({
        where: {
          OR: [
            { fecha_extintor: null },
            { fecha_extintor: { lt: hoy } },
          ],
        },
      }),
    ])

    const topBuses = rawTopIncidentesPorBus as TopIncidenteBus[]

    const up = (s: string) => s.toUpperCase()

    const resumen = {
      totalBuses,
      busesOperativos: busesPorEstado
        .filter((b) => up(b.estado).includes('OPERAT'))
        .reduce((acc, b) => acc + b.cantidad, 0),
      busesEnTaller: busesPorEstado
        .filter((b) => up(b.estado).includes('TALLER'))
        .reduce((acc, b) => acc + b.cantidad, 0),
      busesFueraServicio: busesPorEstado
        .filter((b) => up(b.estado).includes('FUERA'))
        .reduce((acc, b) => acc + b.cantidad, 0),
      kmPromedio: kmStats._avg.kilometraje ?? null,
      kmMaximo: kmStats._max.kilometraje ?? null,
      busesSinRevisionVigente: busesRevisionVencida,
      busesSinExtintorVigente: busesExtintorVigente,
      mantUltimoMes,
      incidentesUltimos30,
    }

    // ================== CREAR PDF ==================
    const doc = new PDFDocument({
      margin: 50,
      bufferPages: true,
      info: {
        Title: 'Reporte general de flota',
        Author: 'CheckBus',
      },
    })
    const stream = new PassThrough()
    doc.pipe(stream)

    event.node.res.setHeader('Content-Type', 'application/pdf')
    event.node.res.setHeader(
      'Content-Disposition',
      'attachment; filename="reporte-flota.pdf"',
    )

    // ========== HEADER CON LOGO, TÍTULO Y LÍNEA AZUL ==========
    const logoPath = join(process.cwd(), 'assets', 'fotos', 'logo.png')

    const headerY = doc.page.margins.top
    try {
      doc.image(logoPath, doc.page.margins.left, headerY - 5, { width: 60 })
    } catch {
      // si no hay logo, no fallamos
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(18)
      .fillColor(colors.dark)
      .text('Reporte general de flota', doc.page.margins.left + 70, headerY - 3)

    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(colors.medium)
      .text(
        `Generado el ${fmtDateTimeNow()} · Sistema CheckBus`,
        doc.page.margins.left + 70,
        headerY + 18,
      )

    // línea azul bajo el header
    const lineY = headerY + 40
    doc
      .moveTo(doc.page.margins.left, lineY)
      .lineTo(doc.page.width - doc.page.margins.right, lineY)
      .lineWidth(2)
      .strokeColor(colors.primary)
      .stroke()

    doc.y = lineY + 15
    doc.fillColor(colors.dark)

    // ========== RESUMEN EN PANEL ==========
    addSectionTitle(doc, 'Resumen de la flota')

    const resumenRows = [
      { label: 'Total de buses', value: resumen.totalBuses },
      { label: 'Buses operativos', value: resumen.busesOperativos },
      { label: 'Buses en taller', value: resumen.busesEnTaller },
      {
        label: 'Buses fuera de servicio',
        value: resumen.busesFueraServicio,
        highlight: resumen.busesFueraServicio > 0,
      },
      {
        label: 'Kilometraje promedio',
        value:
          resumen.kmPromedio !== null ? `${resumen.kmPromedio.toFixed(0)} km` : '—',
      },
      {
        label: 'Kilometraje máximo',
        value: resumen.kmMaximo !== null ? `${resumen.kmMaximo.toFixed(0)} km` : '—',
      },
      {
        label: 'Buses sin revisión técnica vigente',
        value: resumen.busesSinRevisionVigente,
        highlight: resumen.busesSinRevisionVigente > 0,
      },
      {
        label: 'Buses sin extintor vigente',
        value: resumen.busesSinExtintorVigente,
        highlight: resumen.busesSinExtintorVigente > 0,
      },
      { label: 'Mantenciones este mes', value: resumen.mantUltimoMes },
      { label: 'Incidentes últimos 30 días', value: resumen.incidentesUltimos30 },
    ]

    addSummaryPanel(doc, resumenRows)

    // ========== DISTRIBUCIÓN DE FLOTA ==========
    addSectionTitle(doc, 'Distribución de flota')

    if (!busesPorEstado.length) {
      doc.fontSize(11).fillColor(colors.medium).text('No hay buses registrados.')
    } else {
      busesPorEstado.forEach((b: any) => {
        addBullet(doc, `${b.estado}: ${b.cantidad} bus(es)`)
      })
    }

    // ========== ESTADO DE MANTENCIONES ==========
    addSectionTitle(doc, 'Estado de mantenciones')

    if (!mantPorEstado.length) {
      doc.fontSize(11).fillColor(colors.medium).text('No hay mantenciones registradas.')
    } else {
      mantPorEstado.forEach((m: any) => {
        addBullet(doc, `${m.estado}: ${m.cantidad} mantención(es)`)
      })
    }

    // ========== TOP INCIDENTES ==========
    addSectionTitle(doc, 'Buses con más incidentes (últimos 30 días)')

    if (!topBuses.length) {
      doc
        .fontSize(11)
        .fillColor(colors.medium)
        .text('No se registran incidentes en los últimos 30 días.')
    } else {
      topBuses.forEach((b, idx) => {
        const medal =
          idx === 0 ? '#1' : idx === 1 ? '#2' : idx === 2 ? '#3' : `${idx + 1}`
        addBullet(doc, `${medal} ${b.patente}: ${b.cantidad} incidente(s)`)
      })
    }

    // ========== PÁGINA 2: INCIDENTES ==========
    doc.addPage()
    addSectionTitle(doc, 'Incidentes recientes (últimos 30 días)')

    if (!incidentesRecientes.length) {
      doc
        .fontSize(11)
        .fillColor(colors.medium)
        .text('No se registran incidentes en los últimos 30 días.')
    } else {
      incidentesRecientes.forEach((i: any) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(11)
          .fillColor(colors.dark)
          .text(
            `[${fmtDate(i.fecha)}] Bus: ${i.bus?.patente ?? '—'} · ${
              i.tipo?.nombre_tipo ?? '—'
            } · Estado: ${i.estado?.nombre_estado ?? '—'}`,
          )

        if (i.descripcion) {
          const text =
            i.descripcion.length > 120
              ? i.descripcion.substring(0, 120) + '...'
              : i.descripcion
          doc
            .font('Helvetica')
            .fontSize(10)
            .fillColor(colors.medium)
            .text(`Descripción: ${text}`)
        }

        doc.moveDown(0.7)
      })
    }

    // ========== ALERTAS ACTIVAS ==========
    addSectionTitle(doc, 'Alertas activas')

    if (!alertasActivas.length) {
      doc.fontSize(11).fillColor(colors.medium).text('No hay alertas activas.')
    } else {
      alertasActivas.forEach((a: any) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(11)
          .fillColor(colors.dark)
          .text(`[${fmtDate(a.fecha_creacion)}] ${a.titulo}`)

        doc
          .font('Helvetica')
          .fontSize(10)
          .fillColor(colors.medium)
          .text(
            `Bus: ${a.bus?.patente ?? '—'} · Prioridad: ${
              a.prioridad ?? '—'
            } · Estado: ${a.estado?.nombre_estado ?? '—'}`,
          )

        if (a.descripcion) {
          const text =
            a.descripcion.length > 120
              ? a.descripcion.substring(0, 120) + '...'
              : a.descripcion
          doc.text(`Detalle: ${text}`)
        }

        doc.moveDown(0.7)
      })
    }

    // ========== PÁGINA 3: DOCUMENTOS ==========
    doc.addPage()
    addSectionTitle(doc, 'Documentos por vencer (próximos 30 días)')

    if (!docsPorVencer.length) {
      doc
        .fontSize(11)
        .fillColor(colors.medium)
        .text('No hay documentos próximos a vencer.')
    } else {
      docsPorVencer.forEach((d: any) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(11)
          .fillColor(colors.dark)
          .text(`${d.tipo?.nombre_tipo ?? 'Documento'} · Bus: ${d.bus?.patente ?? '—'}`)

        doc
          .font('Helvetica')
          .fontSize(10)
          .fillColor(colors.medium)
          .text(
            `Vence: ${fmtDate(d.fecha_caducidad)} · Estado: ${
              d.estado?.nombre_estado ?? '—'
            } · Archivo: ${d.nombre_archivo}`,
          )

        doc.moveDown(0.7)
      })
    }

    // ========== FOOTER EN TODAS LAS PÁGINAS ==========
    const range = doc.bufferedPageRange()
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i)
      const pageNumber = i - range.start + 1

      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor(colors.medium)
        .text(
          `CheckBus · Reporte de flota · Página ${pageNumber} de ${range.count}`,
          doc.page.margins.left,
          doc.page.height - 30,
          {
            width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
            align: 'center',
          },
        )
    }

    doc.end()
    return sendStream(event, stream)
  } catch (err) {
    console.error('Error generando PDF de flota:', err)
    event.node.res.statusCode = 500
    return { message: 'Error generando el PDF de flota' }
  }
})
