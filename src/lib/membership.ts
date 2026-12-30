import { env } from '../config/env'

// Período de una membresía que empieza ahora
export function newMembershipPeriod() {
  const startDate = new Date()
  const endDate = new Date(startDate)
  endDate.setDate(endDate.getDate() + env.MEMBERSHIP_DURATION_DAYS)
  return { startDate, endDate }
}
