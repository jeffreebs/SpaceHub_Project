import { Request, Response, NextFunction } from 'express'
import { AppError } from '../lib/errors'
import { userFromHeader } from '../lib/jwt'

export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  const user = userFromHeader(req.headers.authorization)
  if (!user) throw new AppError('UNAUTHENTICATED', 'Token required')

  req.user = user
  next()
}

export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.role !== 'ADMIN') throw new AppError('FORBIDDEN', 'Admin role required')
  next()
}
