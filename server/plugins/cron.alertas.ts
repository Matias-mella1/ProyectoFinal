// server/plugins/cron.alertas.ts
import { CronJob } from 'cron'
import { generarAlertas } from '../lib/alertas'

declare global {
  // @ts-ignore
  var __ALERTS_CRON__: CronJob | undefined
}

export default defineNitroPlugin(() => {
  // Evita múltiples registros en dev/HMR
  if (globalThis.__ALERTS_CRON__) return

  const cronExpr = process.env.ALERTS_CRON || '5 8 * * *' // por defecto diario 08:05
  const job = new CronJob(
    cronExpr,
    () => generarAlertas().catch(console.error),
    null,
    true,
    'America/Santiago'
  )

  globalThis.__ALERTS_CRON__ = job
})
