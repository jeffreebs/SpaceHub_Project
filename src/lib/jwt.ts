import jwt, { SignOptions } from 'jsonwebtoken'
import { Role } from '@prisma/client'
import { z } from 'zod'
import { env } from '../config/env'
import { AuthUser } from '../types'

const payloadSchema = z.object({
  userId: z.number().int(),
  email: z.string(),
  role: z.enum(Role)
})

export function signToken(user: AuthUser): string {
  return jwt.sign(user, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn']
  })
}

// jwt.verify comprueba la firma y el vencimiento (jwt.decode solo lee el contenido).
// Devuelve null si el token no es válido.
export function verifyToken(token: string): AuthUser | null {
  try {
    const { userId, email, role } = payloadSchema.parse(
      jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] })
    )
    return { userId, email, role }
  } catch {
    return null
  }
}
