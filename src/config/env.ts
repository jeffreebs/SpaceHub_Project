import 'dotenv/config'
import { z } from 'zod'

// Valida las variables de entorno al arrancar. Si falta algo crítico (como JWT_SECRET),
// el servidor se niega a iniciar en vez de usar un valor inseguro por defecto.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('1h'),
  MEMBERSHIP_DURATION_DAYS: z.coerce.number().int().positive().default(30),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100)
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:')
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`)
  }
  console.error('   Revisá tu archivo .env (usá .env.example como guía).')
  process.exit(1)
}

export const env = parsed.data