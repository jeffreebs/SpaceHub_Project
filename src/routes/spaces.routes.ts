import { Router } from 'express'
import { Prisma, SpaceType } from '@prisma/client'
import { z } from 'zod'
import prisma from '../lib/prisma'
import { dateSchema, idSchema } from '../lib/validation'
import { authenticate, requireAdmin } from '../middleware/auth.middleware'
import { asyncHandler } from '../middleware/error.middleware'

const router = Router()

const createSchema = z.object({
  name: z.string().trim().min(1),
  type: z.enum(SpaceType),
  capacity: z.number().int().positive().max(2147483647),
  pricePerHour: z.number().nonnegative().max(1000000).multipleOf(0.01),
  location: z.string().trim().min(1)
})

const updateSchema = createSchema.extend({ isActive: z.boolean() }).partial()

const filtersSchema = z
  .object({
    type: z.enum(SpaceType).optional(),
    minCapacity: z.coerce.number().int().positive().max(2147483647).optional(),
    location: z.string().optional(),
    startTime: dateSchema.optional(),
    endTime: dateSchema.optional()
  })
  .refine((f) => !f.startTime === !f.endTime, 'startTime and endTime must be sent together')
  .refine((f) => !f.startTime || !f.endTime || f.endTime > f.startTime, 'endTime must be after startTime')

const isNotFound = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025'

router.get('/', asyncHandler(async (req, res) => {
  const { type, minCapacity, location, startTime, endTime } = filtersSchema.parse(req.query)

  const spaces = await prisma.space.findMany({
    where: {
      isActive: true,
      ...(type && { type }),
      ...(minCapacity && { capacity: { gte: minCapacity } }),
      ...(location && { location }),
      // Libre en ese horario: ninguna reserva activa se cruza con él
      ...(startTime && endTime && {
        bookings: {
          none: { status: { not: 'CANCELLED' }, startTime: { lt: endTime }, endTime: { gt: startTime } }
        }
      })
    },
    orderBy: { id: 'asc' }
  })
  res.json(spaces)
}))

router.get('/:id', asyncHandler(async (req, res) => {
  const space = await prisma.space.findUnique({ where: { id: idSchema.parse(req.params.id) } })

  if (!space || !space.isActive) {
    return res.status(404).json({ error: 'Space not found' })
  }

  res.json(space)
}))

router.post('/', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { name, type, capacity, pricePerHour, location } = createSchema.parse(req.body)
  const space = await prisma.space.create({ data: { name, type, capacity, pricePerHour, location } })
  res.status(201).json(space)
}))

router.put('/:id', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const data = updateSchema.parse(req.body)

  try {
    res.json(await prisma.space.update({ where: { id }, data }))
  } catch (error) {
    if (isNotFound(error)) return res.status(404).json({ error: 'Space not found' })
    throw error
  }
}))

// Desactiva en vez de borrar, para conservar el historial de reservas
router.delete('/:id', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id)

  try {
    await prisma.space.update({ where: { id }, data: { isActive: false } })
    res.json({ message: 'Space deactivated' })
  } catch (error) {
    if (isNotFound(error)) return res.status(404).json({ error: 'Space not found' })
    throw error
  }
}))

export default router
