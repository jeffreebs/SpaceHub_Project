import { Router } from 'express'
import { MembershipPlan } from '@prisma/client'
import { z } from 'zod'
import { idSchema } from '../lib/validation'
import { authenticate, requireAdmin } from '../middleware/auth.middleware'
import { asyncHandler } from '../middleware/error.middleware'
import { changePlan, listActiveMemberships, renewMembership } from '../services/memberships.service'

const router = Router()

const changePlanSchema = z.object({ plan: z.enum(MembershipPlan) })

router.use(authenticate, requireAdmin)

router.get('/', asyncHandler(async (req, res) => {
  res.json(await listActiveMemberships())
}))

router.patch('/:userId', asyncHandler(async (req, res) => {
  const userId = idSchema.parse(req.params.userId)
  const { plan } = changePlanSchema.parse(req.body)
  res.json(await changePlan(userId, plan))
}))

router.post('/:userId/renew', asyncHandler(async (req, res) => {
  res.json(await renewMembership(idSchema.parse(req.params.userId)))
}))

export default router
