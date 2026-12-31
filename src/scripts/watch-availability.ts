import { createClient } from 'graphql-ws'
import WebSocket from 'ws'
import { env } from '../config/env'

const spaceId = process.argv[2]

const client = createClient({
  url: `ws://localhost:${env.PORT}/api/graphql`,
  webSocketImpl: WebSocket,
  lazy: false,
  retryAttempts: 0,
  onNonLazyError: () => {
    console.error('No se pudo conectar. ¿Está corriendo el servidor?')
    process.exit(1)
  },
  on: { connected: () => console.log('Escuchando cambios (Ctrl+C para salir)...') }
})

client.subscribe(
  {
    query: `subscription ($spaceId: ID) {
      spaceAvailabilityChanged(spaceId: $spaceId) { spaceId available reason startTime endTime }
    }`,
    variables: { spaceId }
  },
  {
    next: ({ data }) => console.log(JSON.stringify(data?.spaceAvailabilityChanged)),
    error: (error) => {
      console.error('Error en la suscripción:', error)
      process.exit(1)
    },
    complete: () => process.exit(0)
  }
)
