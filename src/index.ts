import { env } from './config/env'
import express from 'express'
import cors from 'cors'
import fs from 'fs'
import path from 'path'
import { createServer } from 'http'
import { buildSchema } from 'graphql'
import { graphqlHTTP } from 'express-graphql'
import { useServer } from 'graphql-ws/lib/use/ws'
import swaggerUi from 'swagger-ui-express'
import { WebSocketServer } from 'ws'
import authRoutes from './routes/auth.routes'
import spacesRoutes from './routes/spaces.routes'
import reservationsRoutes from './routes/reservations.routes'
import membershipsRoutes from './routes/memberships.routes'
import { openapi } from './docs/openapi'
import { rootValue } from './graphql/resolvers'
import { verifyToken } from './lib/jwt'
import { errorHandler, notFoundHandler } from './middleware/error.middleware'

const typeDefs = fs.readFileSync(path.join(__dirname, 'graphql', 'schema.graphql'), 'utf8')
const schema = buildSchema(typeDefs)

const app = express()
const PORT = env.PORT
const GRAPHQL_PATH = '/api/graphql'

// Sin token, o con uno inválido, el usuario de GraphQL es anónimo (null)
const userFromHeader = (header: unknown) =>
  typeof header === 'string' ? verifyToken(header.replace('Bearer ', '')) : null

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

app.use(GRAPHQL_PATH, graphqlHTTP((req) => ({
  schema,
  rootValue,
  graphiql: { headerEditorEnabled: true },
  context: { user: userFromHeader(req.headers.authorization) }
})))

app.use(notFoundHandler)
app.use(errorHandler)

// Las suscripciones usan WebSocket sobre el mismo puerto y la misma ruta
const server = createServer(app)
useServer(
  {
    schema,
    roots: { query: rootValue, subscription: rootValue },
    context: (ctx) => ({ user: userFromHeader(ctx.connectionParams?.Authorization) })
  },
  new WebSocketServer({ server, path: GRAPHQL_PATH })
)

server.listen(PORT, () => {
  console.log(`SpaceHub API running on port ${PORT}`)
  console.log(`API docs: http://localhost:${PORT}/api/docs`)
  console.log(`GraphQL playground: http://localhost:${PORT}${GRAPHQL_PATH}`)
})

export default app
