import { Router } from 'express'
import { Prisma, User } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { env } from '../config/env'
import prisma from '../lib/prisma'
import { signToken } from '../lib/jwt'
import { newMembershipPeriod } from '../lib/membership'
import { asyncHandler } from '../middleware/error.middleware'

const router = Router()

// Frena los intentos de adivinar contraseñas
router.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts, try again later' }
  })
)

const emailSchema = z.string().trim().toLowerCase().pipe(z.email())

const registerSchema = z.object({
  name: z.string().trim().min(1),
  email: emailSchema,
  password: z
    .string()
    .min(8)
    // bcrypt ignora lo que pase de 72 bytes
    .refine((value) => Buffer.byteLength(value) <= 72, 'Password must be at most 72 bytes')
})

const loginSchema = z.object({ email: emailSchema, password: z.string() })

const authResponse = (user: User) => ({
  user: { id: user.id, name: user.name, email: user.email, role: user.role },
  token: signToken({ userId: user.id, email: user.email, role: user.role })
})

router.post('/register', asyncHandler(async (req, res) => {
  const { name, email, password } = registerSchema.parse(req.body)

  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: await bcrypt.hash(password, 10),
        role: 'MEMBER',
        // Todo usuario empieza con una membresía BASIC activa
        membership: { create: newMembershipPeriod() }
      }
    })
    res.status(201).json(authResponse(user))
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Email already registered' })
    }
    throw error
  }
}))

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body)

  const user = await prisma.user.findUnique({ where: { email } })

  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: 'Invalid credentials' })
  }

  res.json(authResponse(user))
}))

export default router
