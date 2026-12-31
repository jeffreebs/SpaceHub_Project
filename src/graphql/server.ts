import { Express, NextFunction, Request, Response } from 'express'
import { graphqlHTTP } from 'express-graphql'
import fs from 'fs'
import { buildSchema, GraphQLError } from 'graphql'
import { useServer } from 'graphql-ws/lib/use/ws'
import { Server } from 'http'
import path from 'path'
import { WebSocketServer } from 'ws'
import { userFromHeader } from '../lib/jwt'
import { formatGraphQLError } from './errors'
import { rootValue } from './resolvers'

export const GRAPHQL_PATH = '/api/graphql'

const INVALID_TOKEN_CLOSE_CODE = 4401

const schema = buildSchema(fs.readFileSync(path.join(__dirname, 'schema.graphql'), 'utf8'))

const toGraphQLError = (error: Error) =>
  new GraphQLError(error.message, undefined, undefined, undefined, undefined, error)

const authenticateGraphQL = (req: Request, res: Response, next: NextFunction) => {
  try {
    req.user = userFromHeader(req.headers.authorization)
  } catch (error: any) {
    return res.status(error.status).json({ errors: [formatGraphQLError(toGraphQLError(error))] })
  }
  next()
}

export function mountGraphQL(app: Express) {
  app.use(
    GRAPHQL_PATH,
    authenticateGraphQL,
    graphqlHTTP((req) => ({
      schema,
      rootValue,
      graphiql: { headerEditorEnabled: true },
      context: { user: (req as Request).user },
      customFormatErrorFn: formatGraphQLError
    }))
  )
}

export function mountSubscriptions(server: Server) {
  useServer(
    {
      schema,
      roots: { query: rootValue, subscription: rootValue },
      onConnect: ({ connectionParams, extra }) => {
        try {
          userFromHeader(connectionParams?.Authorization)
          return true
        } catch (error: any) {
          extra.socket.close(INVALID_TOKEN_CLOSE_CODE, error.message)
          return false
        }
      },
      onSubscribe: ({ connectionParams }) => {
        try {
          userFromHeader(connectionParams?.Authorization)
        } catch (error: any) {
          return [toGraphQLError(error)]
        }
      },
      context: ({ connectionParams }) => ({ user: userFromHeader(connectionParams?.Authorization) }),
      onNext: (_ctx, _message, _args, result) =>
        result.errors && { ...result, errors: result.errors.map(formatGraphQLError) as any },
      onError: (_ctx, _message, errors) => errors.map(formatGraphQLError) as any
    },
    new WebSocketServer({ server, path: GRAPHQL_PATH })
  )
}
