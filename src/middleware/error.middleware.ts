import { Request, Response, NextFunction, RequestHandler } from 'express'
import { ZodError } from 'zod'

// Express 4 no captura los errores de funciones async: esto los pasa a errorHandler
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

  if (error instanceof ZodError) {
    return res.status(400).json({
      error: 'Invalid data',
      details: error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
    })
  }

  // Errores del cliente detectados por Express, como un JSON mal formado
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'Invalid request' })
  }

  // El detalle queda en el servidor, no se le muestra al cliente
  console.error(error)
  res.status(500).json({ error: 'Internal server error' })
}
