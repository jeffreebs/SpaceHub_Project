import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../lib/errors'
import prisma from '../lib/prisma'
import { publishBookingChange } from '../lib/pubsub'
import { dateSchema, idSchema, publicUser } from '../lib/validation'
import { AuthUser } from '../types'

const MS_PER_HOUR = 1000 * 60 * 60

const bookingDetail = { user: { select: publicUser }, space: true } as const

export const createReservationSchema = z
  .object({ spaceId: idSchema, startTime: dateSchema, endTime: dateSchema })
  .refine((b) => b.endTime > b.startTime, { path: ['endTime'], message: 'endTime must be after startTime' })
  .refine((b) => b.startTime > new Date(), { path: ['startTime'], message: 'startTime must be in the future' })

export const activeBookingsBetween = (startTime: Date, endTime: Date) =>
  ({
    status: { not: 'CANCELLED' },
    startTime: { lt: endTime },
    endTime: { gt: startTime }
  }) satisfies Prisma.BookingWhereInput

const unavailable = () => new AppError('CONFLICT', 'The space is not available at that time')

export async function createReservation(
  user: AuthUser,
  { spaceId, startTime, endTime }: z.infer<typeof createReservationSchema>
) {
  const space = await prisma.space.findUnique({ where: { id: spaceId } })
  if (!space || !space.isActive) throw new AppError('NOT_FOUND', 'Space not found or inactive')

  const conflict = await prisma.booking.findFirst({
    where: { spaceId, ...activeBookingsBetween(startTime, endTime) }
  })
  if (conflict) throw unavailable()

  const totalPrice = space.pricePerHour
    .mul(endTime.getTime() - startTime.getTime())
    .div(MS_PER_HOUR)
    .toDecimalPlaces(2)

  try {
    const booking = await prisma.booking.create({
      data: { userId: user.userId, spaceId, startTime, endTime, status: 'CONFIRMED', totalPrice }
    })
    await publishBookingChange(booking)
    return booking
  } catch (error: any) {
    if (String(error?.message).includes('booking_no_overlap')) throw unavailable()
    throw error
  }
}

export function listReservations(user: AuthUser) {
  return prisma.booking.findMany({
    where: user.role === 'ADMIN' ? {} : { userId: user.userId },
    include: bookingDetail,
    orderBy: { startTime: 'asc' }
  })
}

export async function getReservation(user: AuthUser, id: number) {
  const booking = await prisma.booking.findUnique({ where: { id }, include: bookingDetail })

  if (!booking || (user.role !== 'ADMIN' && booking.userId !== user.userId)) {
    throw new AppError('NOT_FOUND', 'Booking not found')
  }
  return booking
}

export async function cancelReservation(user: AuthUser, id: number) {
  const booking = await getReservation(user, id)

  if (booking.status === 'CANCELLED') throw new AppError('CONFLICT', 'Booking already cancelled')
  if (booking.startTime <= new Date()) {
    throw new AppError('CONFLICT', 'A booking that already started cannot be cancelled')
  }

  const cancelled = await prisma.booking.update({ where: { id }, data: { status: 'CANCELLED' } })
  await publishBookingChange(cancelled)
  return cancelled
}
