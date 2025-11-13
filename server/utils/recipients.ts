import { prisma } from '../utils/prisma'

function parseRoles(envValue?: string | null): string[] {
  return (envValue || '')
    .split(',')
    .map(r => r.trim())
    .filter(Boolean)
}

export async function getEmailsByRoles(roleNames: string[]): Promise<string[]> {
  if (!roleNames.length) return []

  const users = await prisma.usuario.findMany({
    where: {
      roles: {
        some: {
          rol: { nombre_rol: { in: roleNames } }
        }
      }
    },
    select: { email: true }
  })

  return Array.from(
    new Set(
      users
        .map(u => (u.email || '').trim())
        .filter(e => e.includes('@'))
    )
  )
}

export function chooseRolesForAlert(kind: 'documento' | 'extintor' | 'incidente'): string[] {
  const def = parseRoles(process.env.ALERTS_DEFAULT_ROLES)

  if (kind === 'documento') return parseRoles(process.env.ALERTS_DOC_ROLES) || def
  if (kind === 'extintor') return parseRoles(process.env.ALERTS_EXTINTOR_ROLES) || def
  if (kind === 'incidente') return parseRoles(process.env.ALERTS_INCIDENTE_ROLES) || def

  return def
}
