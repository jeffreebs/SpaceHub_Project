import { Request, Response, NextFunction, RequestHandler } from 'express'
import { ZodError } from 'zod'
import { AppError } from '../lib/errors'
import { validationDetails } from '../lib/validation'

export const asyncHandler =
  (handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    handler(req, res).catch(next)
  }

export const notFoundHandler = (req: Request, res: Response) => {
  res.status(404).json({ error: 'Route not found' })
}

export const errorHandler = (error: any, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(error)

  if (error instanceof AppError) {
    return res.status(error.status).json({ error: error.message })
  }

  if (error instanceof ZodError) {
    return res.status(400).json({ error: 'Invalid data', details: validationDetails(error) })
  }

  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'Invalid request' })
  }

  console.error(error)
  res.status(500).json({ error: 'Internal server error' })
}
