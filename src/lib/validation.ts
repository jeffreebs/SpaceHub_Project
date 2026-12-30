import { z } from 'zod'

// Los id son Int de PostgreSQL (32 bits)
export const idSchema = z.coerce.number().int().positive().max(2147483647)

// Fecha ISO con zona horaria, por ejemplo 2027-01-15T10:00:00Z
export const dateSchema = z.iso.datetime({ offset: true }).transform((value) => new Date(value))

// Datos de usuario que se pueden devolver: nunca la contraseña
export const publicUser = { id: true, name: true, email: true, role: true } as const
