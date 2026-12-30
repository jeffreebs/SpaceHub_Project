import { Prisma, SpaceType } from '@prisma/client'
import { withFilter } from 'graphql-subscriptions'
import prisma from '../lib/prisma'
import { pubsub, SPACE_AVAILABILITY_CHANGED } from '../lib/pubsub'
import { dateSchema, idSchema, publicUser } from '../lib/validation'
import { AuthUser } from '../types'

interface Context {
  user: AuthUser | null
}

const isAdmin = (context: Context) => context.user?.role === 'ADMIN'

// Convierte fechas y decimales a texto para poder devolverlos por GraphQL
function serialize(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj
  if (obj instanceof Date) return obj.toISOString()
  if (Prisma.Decimal.isDecimal(obj)) return obj.toFixed(2)
  if (Array.isArray(obj)) return obj.map(serialize)
  const result: any = {}
  for (const [key, value] of Object.entries(obj)) {
    result[key] = serialize(value)
  }
  return result
}

// Las reservas incluyen datos personales: solo se cargan para un admin
const bookingsFor = (context: Context) =>
  isAdmin(context) ? { bookings: { include: { user: { select: publicUser } } } } : undefined

interface OccupancyRow {
  name: string
  occupied: boolean
}

const rate = (occupied: number, total: number) => (total > 0 ? (occupied / total) * 100 : 0)

function groupOccupancy(rows: OccupancyRow[]) {
  const groups = new Map<string, { totalSpaces: number; occupiedSpaces: number }>()
  for (const { name, occupied } of rows) {
    const group = groups.get(name) ?? { totalSpaces: 0, occupiedSpaces: 0 }
    group.totalSpaces++
    if (occupied) group.occupiedSpaces++
    groups.set(name, group)
  }
  return [...groups]
    .map(([name, g]) => ({ name, ...g, occupancyRate: rate(g.occupiedSpaces, g.totalSpaces) }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

function parseDate(value?: string): Date | undefined {
  if (!value) return undefined
  const parsed = dateSchema.safeParse(value)
  if (!parsed.success) throw new Error('Invalid date: use ISO 8601 with time zone')
  return parsed.data
}

async function revenueByPeriod({ period, from, to }: { period: string; from?: string; to?: string }) {
  const fromDate = parseDate(from)
  const toDate = parseDate(to)
  // Prisma no agrupa por mes o semana, así que se usa SQL con parámetros
  // startTime se guarda en UTC sin zona: las fechas se convierten a UTC para compararlas
  const rows = await prisma.$queryRaw<{ periodStart: Date; revenue: Prisma.Decimal }[]>`
    SELECT date_trunc(${period.toLowerCase()}, "startTime") AS "periodStart", SUM("totalPrice") AS revenue
    FROM "Booking"
    WHERE "status" = 'CONFIRMED'
      ${fromDate ? Prisma.sql`AND "startTime" >= ${fromDate}::timestamptz AT TIME ZONE 'UTC'` : Prisma.empty}
      ${toDate ? Prisma.sql`AND "startTime" < ${toDate}::timestamptz AT TIME ZONE 'UTC'` : Prisma.empty}
    GROUP BY 1
    ORDER BY 1`
  return rows.map((r) => ({ periodStart: r.periodStart.toISOString(), revenue: r.revenue.toNumber() }))
}

export const rootValue = {
  spaces: async (
    { type, minCapacity }: { type?: SpaceType; minCapacity?: number },
    context: Context
  ) => {
    return serialize(
      await prisma.space.findMany({
        where: {
          isActive: true,
          ...(type && { type }),
          ...(minCapacity && { capacity: { gte: minCapacity } })
        },
        include: bookingsFor(context)
      })
    )
  },

  space: async ({ id }: { id: string }, context: Context) => {
    const parsedId = idSchema.safeParse(id)
    if (!parsedId.success) throw new Error('Invalid id')

    return serialize(
      await prisma.space.findFirst({
        where: { id: parsedId.data, ...(!isAdmin(context) && { isActive: true }) },
        include: bookingsFor(context)
      })
    )
  },

  occupancyAnalytics: async (_args: unknown, context: Context) => {
    if (!isAdmin(context)) throw new Error('Admin role required')

    const now = new Date()
    const soon = new Date(now)
    soon.setDate(soon.getDate() + 7)

    // Un espacio está ocupado si tiene una reserva confirmada en este momento
    const activeSpaces = await prisma.space.findMany({
      where: { isActive: true },
      select: {
        location: true,
        type: true,
        bookings: {
          where: { status: 'CONFIRMED', startTime: { lte: now }, endTime: { gt: now } },
          select: { id: true }
        }
      }
    })
    const spaces = activeSpaces.map((s) => ({ ...s, occupied: s.bookings.length > 0 }))
    const totalSpaces = spaces.length
    const occupancyRate = rate(spaces.filter((s) => s.occupied).length, totalSpaces)
    const occupancyByLocation = groupOccupancy(spaces.map((s) => ({ name: s.location, occupied: s.occupied })))
    const occupancyByType = groupOccupancy(spaces.map((s) => ({ name: s.type, occupied: s.occupied })))

    const revenue = await prisma.booking.aggregate({
      where: { status: 'CONFIRMED' },
      _sum: { totalPrice: true }
    })
    const totalRevenue = revenue._sum.totalPrice?.toNumber() ?? 0

    const membershipsExpiringSoon = await prisma.membership.count({
      where: { endDate: { gte: now, lte: soon } }
    })

    const topBookers = await prisma.booking.groupBy({
      by: ['userId'],
      where: { status: { not: 'CANCELLED' } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 5
    })
    const users = await prisma.user.findMany({
      where: { id: { in: topBookers.map((b) => b.userId) } },
      select: { id: true, name: true }
    })
    // findMany no respeta el orden del ranking, así que se rearma
    const names = new Map(users.map((u) => [u.id, u.name]))
    const topUsers = topBookers.map((b) => names.get(b.userId))

    return {
      totalSpaces,
      occupancyRate,
      occupancyByLocation,
      occupancyByType,
      totalRevenue,
      revenueByPeriod,
      membershipsExpiringSoon,
      topUsers
    }
  },

  // Es pública, igual que la disponibilidad de GET /api/spaces
  spaceAvailabilityChanged: ({ spaceId }: { spaceId?: string }) => {
    const parsedId = idSchema.optional().safeParse(spaceId ?? undefined)
    if (!parsedId.success) throw new Error('Invalid id')

    return withFilter(
      () => pubsub.asyncIterator(SPACE_AVAILABILITY_CHANGED),
      (payload) => !parsedId.data || payload.spaceAvailabilityChanged.spaceId === parsedId.data
    )()
  }
}
