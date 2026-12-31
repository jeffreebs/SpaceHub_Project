import { Router } from 'express'
import { idSchema } from '../lib/validation'
import { authenticate } from '../middleware/auth.middleware'
import { asyncHandler } from '../middleware/error.middleware'
import {
  cancelReservation,
  createReservation,
  createReservationSchema,
  getReservation,
  listReservations
} from '../services/reservations.service'

const router = Router()

router.use(authenticate)

router.post('/', asyncHandler(async (req, res) => {
  const data = createReservationSchema.parse(req.body)
  res.status(201).json(await createReservation(req.user, data))
}))

router.get('/', asyncHandler(async (req, res) => {
  res.json(await listReservations(req.user))
}))

router.get('/:id', asyncHandler(async (req, res) => {
  res.json(await getReservation(req.user, idSchema.parse(req.params.id)))
}))

router.patch('/:id/cancel', asyncHandler(async (req, res) => {
  res.json(await cancelReservation(req.user, idSchema.parse(req.params.id)))
}))

export default router
