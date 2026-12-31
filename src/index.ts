import { env } from './config/env'
import express from 'express'
import cors from 'cors'
import { createServer } from 'http'
import swaggerUi from 'swagger-ui-express'
import authRoutes from './routes/auth.routes'
import spacesRoutes from './routes/spaces.routes'
import reservationsRoutes from './routes/reservations.routes'
import membershipsRoutes from './routes/memberships.routes'
import { openapi } from './docs/openapi'
import { GRAPHQL_PATH, mountGraphQL, mountSubscriptions } from './graphql/server'
import { errorHandler, notFoundHandler } from './middleware/error.middleware'

const app = express()
const PORT = env.PORT

app.use(cors())
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'SpaceHub API is running' })
})

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi))
app.use('/api/auth', authRoutes)
app.use('/api/spaces', spacesRoutes)
app.use('/api/reservations', reservationsRoutes)
app.use('/api/memberships', membershipsRoutes)
mountGraphQL(app)

app.use(notFoundHandler)
app.use(errorHandler)

const server = createServer(app)
mountSubscriptions(server)

server.listen(PORT, () => {
  console.log(`SpaceHub API running on port ${PORT}`)
  console.log(`API docs: http://localhost:${PORT}/api/docs`)
  console.log(`GraphQL playground: http://localhost:${PORT}${GRAPHQL_PATH}`)
})

export default app
