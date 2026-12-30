import bcrypt from 'bcryptjs'
import { env } from '../config/env'
import prisma from '../lib/prisma'
import { newMembershipPeriod } from '../lib/membership'

// Crea (o promueve) el primer administrador. Se puede correr varias veces.
async function main() {
  const email = (process.env.ADMIN_EMAIL || 'admin@spacehub.com').trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD || 'admin12345'

  if (env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD) {
    throw new Error('En producción hay que definir ADMIN_PASSWORD')
  }

  const hash = await bcrypt.hash(password, 10)
  await prisma.user.upsert({
    where: { email },
    update: { password: hash, role: 'ADMIN' },
    create: {
      name: 'Admin',
      email,
      password: hash,
      role: 'ADMIN',
      membership: { create: newMembershipPeriod() }
    }
  })
  console.log(`Admin listo: ${email}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
