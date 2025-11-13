import { generarAlertas } from '../../lib/alertas'

export default defineEventHandler(async () => {
  await generarAlertas()
  return { ok: true, msg: 'Alertas generadas manualmente' }
})
