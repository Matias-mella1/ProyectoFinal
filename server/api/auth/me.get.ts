import { defineEventHandler, getCookie, setResponseStatus } from 'h3'
import jwt from 'jsonwebtoken'
import { prisma } from '../../utils/prisma'

const SECRET = process.env.JWT_SECRET || 'super-secret-key'

export default defineEventHandler(async (event) => {
  try {
    const token = getCookie(event, 'auth_token')
    if (!token) {
      setResponseStatus(event, 401)
      return { user: null }
    }

    // 1) Decodificar JWT
    const decoded = jwt.verify(token, SECRET)

    if (typeof decoded !== 'object' || decoded === null) {
      setResponseStatus(event, 401)
      return { user: null }
    }

    const payload = decoded as any

    // 2) Obtener usuario FRESCO desde BD (AQUÍ ESTÁ LA SOLUCIÓN)
    const u = await prisma.usuario.findUnique({
      where: { id_usuario: payload.sub },
      include: { roles: { include: { rol: true } } },
    })

    if (!u) {
      setResponseStatus(event, 401)
      return { user: null }
    }

    return {
      user: {
        id: u.id_usuario,
        nombre: u.nombre,
        username: u.username,
        roles: u.roles
          .filter(r => r.estado === 'ACTIVO')
          .map(r => r.rol.nombre_rol),
      },
    }
  } catch (e) {
    console.error("auth/me ERROR:", e)
    setResponseStatus(event, 401)
    return { user: null }
  }
})
