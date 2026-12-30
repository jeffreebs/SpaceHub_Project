import { Router } from 'express'
import { z } from 'zod'
import prisma from '../lib/prisma'
import { publishAvailability } from '../lib/pubsub'
import { dateSchema, idSchema, publicUser } from '../lib/validation'
import { authenticate } from '../middleware/auth.middleware'
import { asyncHandler } from '../middleware/error.middleware'

const router = Router()

const MS_PER_HOUR = 1000 * 60 * 60

const createSchema = z
  .object({ spaceId: idSchema, startTime: dateSchema, endTime: dateSchema })
  .refine((b) => b.endTime > b.startTime, { path: ['endTime'], message: 'endTime must be after startTime' })
  .refine((b) => b.startTime > new Date(), { path: ['startTime'], message: 'startTime must be in the future' })

router.use(authenticate)

router.post('/', asyncHandler(async (req, res) => {
  const { spaceId, startTime, endTime } = createSchema.parse(req.body)

  const space = await prisma.space.findUnique({ where: { id: spaceId } })

  if (!space || !space.isActive) {
    return res.status(404).json({ error: 'Space not found or inactive' })
  }

  // Dos horarios se cruzan si cada uno empieza antes de que termine el otro
  const conflict = await prisma.booking.findFirst({
    where: {
      spaceId,
      startTime: { lt: endTime },
      endTime: { gt: startTime },
      status: { not: 'CANCELLED' }
    }
  })

  if (conflict) {
    return res.status(409).json({ error: 'The space is not available at that time' })
  }

  // Se opera con Decimal para no perder centavos
  const totalPrice = space.pricePerHour
    .mul(endTime.getTime() - startTime.getTime())
    .div(MS_PER_HOUR)
    .toDecimalPlaces(2)

  try {
    const booking = await prisma.booking.create({
      data: { userId: req.user.userId, spaceId, startTime, endTime, status: 'CONFIRMED', totalPrice }
    })
    await publishAvailability(booking)
    res.status(201).json(booking)
  } catch (error: any) {
    // Si dos pedidos llegan a la vez, la restricción de la base rechaza el segundo
    if (String(error?.message).includes('booking_no_overlap')) {
      return res.status(409).json({ error: 'The space is not available at that time' })
    }
    throw error
  }
}))

// Un miembro ve solo sus reservas; un admin las ve todas
router.get('/', asyncHandler(async (req, res) => {
  const bookings = await prisma.booking.findMany({
    where: req.user.role === 'ADMIN' ? {} : { userId: req.user.userId },
    include: { user: { select: publicUser }, space: true },
    orderBy: { startTime: 'asc' }
  })
  res.json(bookings)
}))

router.get('/:id', asyncHandler(async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: idSchema.parse(req.params.id) },
    include: { user: { select: publicUser }, space: true }
  })

  // Una reserva ajena responde igual que una inexistente
  if (!booking || (req.user.role !== 'ADMIN' && booking.userId !== req.user.userId)) {
    return res.status(404).json({ error: 'Booking not found' })
  }

  res.json(booking)
}))

router.patch('/:id/cancel', asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const booking = await prisma.booking.findUnique({ where: { id } })

  if (!booking || (req.user.role !== 'ADMIN' && booking.userId !== req.user.userId)) {
    return res.status(404).json({ error: 'Booking not found' })
  }

  if (booking.status === 'CANCELLED') {
    return res.status(409).json({ error: 'Booking already cancelled' })
  }

  const cancelled = await prisma.booking.update({ where: { id }, data: { status: 'CANCELLED' } })
  await publishAvailability(cancelled)
  res.json(cancelled)
}))

export default router
