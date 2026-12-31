import { env } from '../config/env'

export function addMembershipPeriod(from: Date) {
  const endDate = new Date(from)
  endDate.setDate(endDate.getDate() + env.MEMBERSHIP_DURATION_DAYS)
  return endDate
}

export function newMembershipPeriod() {
  const startDate = new Date()
  return { startDate, endDate: addMembershipPeriod(startDate) }
}
