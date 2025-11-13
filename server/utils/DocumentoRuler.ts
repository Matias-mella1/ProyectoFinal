// server/utils/documentoRules.ts
const N = (s: string) => (s || '').trim().toLowerCase()

export const TIPOS_CON_CADUCIDAD = new Set<string>([
  'permiso de circulación',
  'revisión técnica',
  'póliza soap',
  'licencia de conducir',
  'certificado médico',
])

// Acepta string | null | undefined
export const categoriaRequiere = (categoria?: string | null) => {
  const c = N(categoria ?? '')
  return {
    requiereBus:           c === 'vehículo',
    requiereUsuario:       c === 'conductor',
    requiereMantenimiento: c === 'mantenimiento',
    requiereIncidente:     c === 'incidente',
  }
}

// Acepta string | null | undefined
export const requiereCaducidadPorNombre = (nombreTipo?: string | null) => {
  return TIPOS_CON_CADUCIDAD.has(N(nombreTipo ?? ''))
}
