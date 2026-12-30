import { Booking } from '@prisma/client'
import { PubSub } from 'graphql-subscriptions'

export const SPACE_AVAILABILITY_CHANGED = 'SPACE_AVAILABILITY_CHANGED'

// En memoria: alcanza para un solo proceso. Con varios servidores haría falta Redis o similar.
export const pubsub = new PubSub()

// Avisa que un horario se ocupó o se liberó. No incluye datos de quien reservó.
export function publishAvailability(booking: Booking) {
  return pubsub.publish(SPACE_AVAILABILITY_CHANGED, {
    spaceAvailabilityChanged: {
      spaceId: booking.spaceId,
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString(),
      available: booking.status === 'CANCELLED'
    }
  })
}
