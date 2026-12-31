import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../lib/errors'
import prisma from '../lib/prisma'
import { dateSchema, publicUser } from '../lib/validation'

const MS_PER_HOUR = 1000 * 60 * 60
const MS_PER_DAY = 24 * MS_PER_HOUR
const DEFAULT_RANGE_DAYS = 30
const EXPIRING_SOON_DAYS = 7
const TOP_USERS_LIMIT = 5

export const rangeSchema = z
  .object({ from: dateSchema.optional(), to: dateSchema.optional() })
  .refine((r) => !r.from || !r.to || r.to > r.from, { path: ['to'], message: 'to must be after from' })

type Range = z.infer<typeof rangeSchema>

interface SpaceUsage {
  location: string
  type: string
  occupiedMs: number
}

const round = (value: number) => Math.round(value * 100) / 100

function summarize(spaces: SpaceUsage[], rangeMs: number) {
  const occupiedMs = spaces.reduce((sum, space) => sum + space.occupiedMs, 0)
  const availableMs = spaces.length * rangeMs
  return {
    totalSpaces: spaces.length,
    occupiedHours: round(occupiedMs / MS_PER_HOUR),
    availableHours: round(availableMs / MS_PER_HOUR),
    occupancyRate: availableMs > 0 ? round((occupiedMs / availableMs) * 100) : 0
  }
}

function summarizeBy(spaces: SpaceUsage[], key: 'location' | 'type', rangeMs: number) {
  const names = [...new Set(spaces.map((space) => space[key]))].sort((a, b) => a.localeCompare(b))
  return names.map((name) => ({
    name,
    ...summarize(spaces.filter((space) => space[key] === name), rangeMs)
  }))
}

export async function getOccupancy(range: Range) {
  const to = range.to ?? new Date()
  const from = range.from ?? new Date(to.getTime() - DEFAULT_RANGE_DAYS * MS_PER_DAY)
  if (from >= to) throw new AppError('BAD_USER_INPUT', 'to must be after from')

  const activeSpaces = await prisma.space.findMany({
    where: { isActive: true },
    select: {
      location: true,
      type: true,
      bookings: {
        where: { status: 'CONFIRMED', startTime: { lt: to }, endTime: { gt: from } },
        select: { startTime: true, endTime: true }
      }
    }
  })

  const spaces = activeSpaces.map(({ location, type, bookings }) => ({
    location,
    type,
    occupiedMs: bookings.reduce((sum, { startTime, endTime }) => {
      const start = Math.max(startTime.getTime(), from.getTime())
      const end = Math.min(endTime.getTime(), to.getTime())
      return sum + (end - start)
    }, 0)
  }))
  const rangeMs = to.getTime() - from.getTime()

  return {
    from,
    to,
    ...summarize(spaces, rangeMs),
    occupancyByLocation: summarizeBy(spaces, 'location', rangeMs),
    occupancyByType: summarizeBy(spaces, 'type', rangeMs)
  }
}

export async function getTotalRevenue() {
  const revenue = await prisma.booking.aggregate({
    where: { status: 'CONFIRMED' },
    _sum: { totalPrice: true }
  })
  return revenue._sum.totalPrice?.toNumber() ?? 0
}

export async function getRevenueByPeriod(period: string, { from, to }: Range) {
  const rows = await prisma.$queryRaw<{ periodStart: Date; revenue: Prisma.Decimal }[]>`
    SELECT date_trunc(${period.toLowerCase()}, "startTime") AS "periodStart", SUM("totalPrice") AS revenue
    FROM "Booking"
    WHERE "status" = 'CONFIRMED'
      ${from ? Prisma.sql`AND "startTime" >= ${from}::timestamptz AT TIME ZONE 'UTC'` : Prisma.empty}
      ${to ? Prisma.sql`AND "startTime" < ${to}::timestamptz AT TIME ZONE 'UTC'` : Prisma.empty}
    GROUP BY 1
    ORDER BY 1`
  return rows.map((row) => ({ periodStart: row.periodStart, revenue: row.revenue.toNumber() }))
}

export function getMembershipsExpiringSoon() {
  const now = new Date()
  return prisma.membership.findMany({
    where: { endDate: { gt: now, lte: new Date(now.getTime() + EXPIRING_SOON_DAYS * MS_PER_DAY) } },
    select: { plan: true, endDate: true, user: { select: publicUser } },
    orderBy: { endDate: 'asc' }
  })
}

export async function getTopUsers() {
  const ranking = await prisma.booking.groupBy({
    by: ['userId'],
    where: { status: { not: 'CANCELLED' } },
    _count: { id: true },
    orderBy: [{ _count: { id: 'desc' } }, { userId: 'asc' }],
    take: TOP_USERS_LIMIT
  })
  const users = await prisma.user.findMany({
    where: { id: { in: ranking.map((entry) => entry.userId) } },
    select: publicUser
  })
  const usersById = new Map(users.map((user) => [user.id, user]))
  return ranking.map((entry) => ({
    user: usersById.get(entry.userId),
    bookingCount: entry._count.id
  }))
}
