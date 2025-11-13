import { getEmailsByRoles, chooseRolesForAlert } from './recipients'

export async function buildRecipients(opts: {
  kind: 'documento' | 'extintor' | 'incidente'
  ownerEmail?: string | null
}) {
  const roles = chooseRolesForAlert(opts.kind)
  const byRoles = await getEmailsByRoles(roles)

  const set = new Set<string>()
  for (const m of byRoles) set.add(m)

  if (opts.ownerEmail?.includes('@')) set.add(opts.ownerEmail)

  const final = Array.from(set)

  if (!final.length) {
    const fb = (process.env.ALERTS_FALLBACK_TO || '').trim()
    if (fb.includes('@')) final.push(fb)
  }

  return final
}
