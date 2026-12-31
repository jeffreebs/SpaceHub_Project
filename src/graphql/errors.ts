import { formatError, GraphQLError } from 'graphql'
import { ZodError } from 'zod'
import { validationDetails } from '../lib/validation'

export function formatGraphQLError(error: GraphQLError) {
  const formatted = formatError(error)
  const original = error.originalError as any

  if (original instanceof ZodError) {
    return {
      ...formatted,
      message: 'Invalid data',
      extensions: { code: 'BAD_USER_INPUT', details: validationDetails(original) }
    }
  }

  const isClientError = !original || original instanceof GraphQLError || original.status < 500
  if (isClientError) return formatted

  console.error(original)
  return {
    ...formatted,
    message: 'Internal server error',
    extensions: { code: 'INTERNAL_SERVER_ERROR' }
  }
}
