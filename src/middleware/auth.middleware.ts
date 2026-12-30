import { Request, Response, NextFunction } from 'express'
import { verifyToken } from '../lib/jwt'

export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token required' })
  }

  const user = verifyToken(authHeader.slice('Bearer '.length))

  if (!user) {
    return res.status(401).json({ error: 'Invalid token' })
  }

  req.user = user
  next()
}

// Se usa siempre después de authenticate
export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Admin role required' })
  }
  next()
}
