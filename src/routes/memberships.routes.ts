import { Router } from 'express'
import { MembershipPlan } from '@prisma/client'
import { z } from 'zod'
import prisma from '../lib/prisma'
import { newMembershipPeriod } from '../lib/membership'
import { idSchema, publicUser } from '../lib/validation'
import { authenticate, requireAdmin } from '../middleware/auth.middleware'
import { asyncHandler } from '../middleware/error.middleware'

const router = Router()

const updateSchema = z.object({ plan: z.enum(MembershipPlan) })

router.use(authenticate, requireAdmin)

router.get('/', asyncHandler(async (req, res) => {
  const memberships = await prisma.membership.findMany({
    include: { user: { select: publicUser } },
    orderBy: { endDate: 'asc' }
  })
  res.json(memberships)
}))

// Asigna el plan y empieza un período nuevo. Si el usuario no tenía membresía, la crea.
router.patch('/:userId', asyncHandler(async (req, res) => {
  const userId = idSchema.parse(req.params.userId)
  const { plan } = updateSchema.parse(req.body)

  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) {
    return res.status(404).json({ error: 'User not found' })
  }

  const period = newMembershipPeriod()

  const membership = await prisma.membership.upsert({
    where: { userId },
    update: { plan, ...period },
    create: { userId, plan, ...period }
  })
  res.json(membership)
}))

export default router
