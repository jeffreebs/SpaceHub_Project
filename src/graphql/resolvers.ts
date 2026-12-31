import { Prisma } from '@prisma/client'
import { withFilter } from 'graphql-subscriptions'
import { AppError } from '../lib/errors'
import { pubsub, SPACE_AVAILABILITY_CHANGED } from '../lib/pubsub'
import { idSchema } from '../lib/validation'
import {
  getMembershipsExpiringSoon,
  getOccupancy,
  getRevenueByPeriod,
  getTopUsers,
  getTotalRevenue,
  rangeSchema
} from '../services/analytics.service'
import {
  findSpace,
  listOccupiedSlots,
  listSpaces,
  occupiedSlotsSchema,
  spaceFiltersSchema
} from '../services/spaces.service'
import { AuthUser } from '../types'

interface Context {
  user: AuthUser | null
}

const isAdmin = ({ user }: Context) => user?.role === 'ADMIN'

function requireAdmin({ user }: Context) {
  if (!user) throw new AppError('UNAUTHENTICATED', 'Token required')
  if (user.role !== 'ADMIN') throw new AppError('FORBIDDEN', 'Admin role required')
}

const withoutNulls = (args: object) =>
  Object.fromEntries(Object.entries(args).filter(([, value]) => value !== null))

function serialize(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj
  if (obj instanceof Date) return obj.toISOString()
  if (Prisma.Decimal.isDecimal(obj)) return obj.toFixed(2)
  if (Array.isArray(obj)) return obj.map(serialize)
  return Object.fromEntries(Object.entries(obj).map(([key, value]) => [key, serialize(value)]))
}

export const rootValue = {
  spaces: async (args: object, context: Context) => {
    const filters = spaceFiltersSchema.parse(withoutNulls(args))
    return serialize(await listSpaces(filters, isAdmin(context)))
  },

  space: async ({ id }: { id: string }, context: Context) =>
    serialize(await findSpace(idSchema.parse(id), isAdmin(context))),

  occupiedSlots: async (args: object) =>
    serialize(await listOccupiedSlots(occupiedSlotsSchema.parse(withoutNulls(args)))),

  occupancyAnalytics: async (args: object, context: Context) => {
    requireAdmin(context)

    const occupancy = await getOccupancy(rangeSchema.parse(withoutNulls(args)))
    return {
      ...serialize(occupancy),
      totalRevenue: () => getTotalRevenue(),
      revenueByPeriod: async ({ period, ...range }: { period: string; from?: string; to?: string }) =>
        serialize(await getRevenueByPeriod(period, rangeSchema.parse(withoutNulls(range)))),
      membershipsExpiringSoon: async () => serialize(await getMembershipsExpiringSoon()),
      topUsers: () => getTopUsers()
    }
  },

  spaceAvailabilityChanged: (args: { spaceId?: string | null }) => {
    const spaceId = idSchema.nullish().parse(args.spaceId)

    return withFilter(
      () => pubsub.asyncIterator(SPACE_AVAILABILITY_CHANGED),
      (payload) => !spaceId || payload.spaceAvailabilityChanged.spaceId === spaceId
    )()
  }
}
