import { ZodError, z } from 'zod'

export const idSchema = z.coerce.number().int().positive().max(2147483647)

export const dateSchema = z.iso.datetime({ offset: true }).transform((value) => new Date(value))

export const publicUser = { id: true, name: true, email: true, role: true } as const

export const validationDetails = (error: ZodError) =>
  error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }))
