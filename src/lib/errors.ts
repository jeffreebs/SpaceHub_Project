export type ErrorCode = 'BAD_USER_INPUT' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT'

const STATUS: Record<ErrorCode, number> = {
  BAD_USER_INPUT: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409
}

export class AppError extends Error {
  readonly status: number
  readonly extensions: { code: ErrorCode }

  constructor(code: ErrorCode, message: string) {
    super(message)
    this.status = STATUS[code]
    this.extensions = { code }
  }
}
