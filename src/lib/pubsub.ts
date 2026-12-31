import { Booking, Space } from '@prisma/client'
import { PubSub } from 'graphql-subscriptions'

export const SPACE_AVAILABILITY_CHANGED = 'SPACE_AVAILABILITY_CHANGED'

export const pubsub = new PubSub()

export function publishBookingChange(booking: Booking) {
  const available = booking.status === 'CANCELLED'
  return pubsub.publish(SPACE_AVAILABILITY_CHANGED, {
    spaceAvailabilityChanged: {
      spaceId: booking.spaceId,
      reason: available ? 'BOOKING_CANCELLED' : 'BOOKING_CREATED',
      available,
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString()
    }
  })
}

export function publishSpaceChange(space: Space) {
  return pubsub.publish(SPACE_AVAILABILITY_CHANGED, {
    spaceAvailabilityChanged: {
      spaceId: space.id,
      reason: space.isActive ? 'SPACE_ACTIVATED' : 'SPACE_DEACTIVATED',
      available: space.isActive,
      startTime: null,
      endTime: null
    }
  })
}
