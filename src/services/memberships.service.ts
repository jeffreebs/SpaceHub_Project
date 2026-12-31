import { MembershipPlan } from '@prisma/client'
import { AppError } from '../lib/errors'
import { addMembershipPeriod, newMembershipPeriod } from '../lib/membership'
import prisma from '../lib/prisma'
import { publicUser } from '../lib/validation'

export function listActiveMemberships() {
  const now = new Date()
  return prisma.membership.findMany({
    where: { startDate: { lte: now }, endDate: { gt: now } },
    include: { user: { select: publicUser } },
    orderBy: { endDate: 'asc' }
  })
}

export async function changePlan(userId: number, plan: MembershipPlan) {
  const membership = await prisma.membership.findUnique({ where: { userId } })
  if (!membership) throw new AppError('NOT_FOUND', 'Membership not found')

  return prisma.membership.update({ where: { userId }, data: { plan } })
}

export async function renewMembership(userId: number) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { membership: true } })
  if (!user) throw new AppError('NOT_FOUND', 'User not found')

  const { membership } = user
  if (!membership) return prisma.membership.create({ data: { userId, ...newMembershipPeriod() } })

  const isActive = membership.endDate > new Date()
  return prisma.membership.update({
    where: { userId },
    data: isActive ? { endDate: addMembershipPeriod(membership.endDate) } : newMembershipPeriod()
  })
}
