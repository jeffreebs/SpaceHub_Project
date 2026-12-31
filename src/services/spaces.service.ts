import { SpaceType } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../lib/errors'
import prisma from '../lib/prisma'
import { publishSpaceChange } from '../lib/pubsub'
import { dateSchema, idSchema, publicUser } from '../lib/validation'
import { activeBookingsBetween } from './reservations.service'

export const createSpaceSchema = z.object({
  name: z.string().trim().min(1),
  type: z.enum(SpaceType),
  capacity: z.number().int().positive().max(2147483647),
  pricePerHour: z.number().nonnegative().max(1000000).multipleOf(0.01),
  location: z.string().trim().min(1)
})

export const updateSpaceSchema = createSpaceSchema.extend({ isActive: z.boolean() }).partial()

export const spaceFiltersSchema = z
  .object({
    type: z.enum(SpaceType).optional(),
    minCapacity: z.coerce.number().int().positive().max(2147483647).optional(),
    location: z.string().optional(),
    startTime: dateSchema.optional(),
    endTime: dateSchema.optional()
  })
  .refine((f) => !f.startTime === !f.endTime, 'startTime and endTime must be sent together')
  .refine((f) => !f.startTime || !f.endTime || f.endTime > f.startTime, 'endTime must be after startTime')

export const occupiedSlotsSchema = z
  .object({ spaceId: idSchema.optional(), startTime: dateSchema, endTime: dateSchema })
  .refine((f) => f.endTime > f.startTime, { path: ['endTime'], message: 'endTime must be after startTime' })

const bookingsWithUser = { bookings: { include: { user: { select: publicUser } } } } as const

const spaceNotFound = () => new AppError('NOT_FOUND', 'Space not found')

export function listSpaces(filters: z.infer<typeof spaceFiltersSchema>, includeBookings = false) {
  const { type, minCapacity, location, startTime, endTime } = filters

  return prisma.space.findMany({
    where: {
      isActive: true,
      ...(type && { type }),
      ...(minCapacity && { capacity: { gte: minCapacity } }),
      ...(location && { location }),
      ...(startTime && endTime && { bookings: { none: activeBookingsBetween(startTime, endTime) } })
    },
    include: includeBookings ? bookingsWithUser : undefined,
    orderBy: { id: 'asc' }
  })
}

export async function getActiveSpace(id: number) {
  const space = await prisma.space.findUnique({ where: { id } })
  if (!space || !space.isActive) throw spaceNotFound()
  return space
}

export function findSpace(id: number, asAdmin: boolean) {
  return prisma.space.findFirst({
    where: { id, ...(!asAdmin && { isActive: true }) },
    include: asAdmin ? bookingsWithUser : undefined
  })
}

export function listOccupiedSlots({ spaceId, startTime, endTime }: z.infer<typeof occupiedSlotsSchema>) {
  return prisma.booking.findMany({
    where: { spaceId, space: { isActive: true }, ...activeBookingsBetween(startTime, endTime) },
    select: { spaceId: true, startTime: true, endTime: true },
    orderBy: [{ startTime: 'asc' }, { spaceId: 'asc' }]
  })
}

export function createSpace({
  name,
  type,
  capacity,
  pricePerHour,
  location
}: z.infer<typeof createSpaceSchema>) {
  return prisma.space.create({ data: { name, type, capacity, pricePerHour, location } })
}

export async function updateSpace(id: number, data: z.infer<typeof updateSpaceSchema>) {
  const { wasActive, space } = await prisma.$transaction(async (tx) => {
    const previous = await tx.space.findUnique({ where: { id } })
    if (!previous) throw spaceNotFound()
    return { wasActive: previous.isActive, space: await tx.space.update({ where: { id }, data }) }
  })

  if (space.isActive !== wasActive) await publishSpaceChange(space)
  return space
}
