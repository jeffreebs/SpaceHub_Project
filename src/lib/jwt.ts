import jwt, { SignOptions } from 'jsonwebtoken'
import { Role } from '@prisma/client'
import { z } from 'zod'
import { env } from '../config/env'
import { AuthUser } from '../types'
import { AppError } from './errors'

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

export function userFromHeader(header: unknown): AuthUser | null {
  if (header === undefined || header === null) return null

  const user =
    typeof header === 'string' && header.startsWith('Bearer ')
      ? verifyToken(header.slice('Bearer '.length))
      : null

  if (!user) throw new AppError('UNAUTHENTICATED', 'Invalid token')
  return user
}
