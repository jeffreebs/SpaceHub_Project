import { Router } from 'express'
import { idSchema } from '../lib/validation'
import { authenticate, requireAdmin } from '../middleware/auth.middleware'
import { asyncHandler } from '../middleware/error.middleware'
import {
  createSpace,
  createSpaceSchema,
  getActiveSpace,
  listSpaces,
  spaceFiltersSchema,
  updateSpace,
  updateSpaceSchema
} from '../services/spaces.service'

const router = Router()

router.get('/', asyncHandler(async (req, res) => {
  res.json(await listSpaces(spaceFiltersSchema.parse(req.query)))
}))

router.get('/:id', asyncHandler(async (req, res) => {
  res.json(await getActiveSpace(idSchema.parse(req.params.id)))
}))

router.post('/', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  res.status(201).json(await createSpace(createSpaceSchema.parse(req.body)))
}))

router.put('/:id', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id)
  res.json(await updateSpace(id, updateSpaceSchema.parse(req.body)))
}))

router.delete('/:id', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  await updateSpace(idSchema.parse(req.params.id), { isActive: false })
  res.json({ message: 'Space deactivated' })
}))

export default router
