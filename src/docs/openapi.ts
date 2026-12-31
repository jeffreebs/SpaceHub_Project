const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })
const json = (schema: object) => ({ content: { 'application/json': { schema } } })
const ok = (description: string, schema: object) => ({ description, ...json(schema) })
const list = (name: string) => ({ type: 'array', items: ref(name) })
const body = (name: string) => ({ required: true, ...json(ref(name)) })
const idParam = (name: string) => ({
  name,
  in: 'path',
  required: true,
  schema: { type: 'integer', minimum: 1 }
})
const query = (name: string, schema: object, description?: string) => ({
  name,
  in: 'query',
  schema,
  description
})

const DESCRIPTIONS: Record<number, string> = {
  400: 'Datos inválidos',
  401: 'Falta el token o no es válido',
  403: 'Requiere rol ADMIN',
  404: 'No encontrado',
  409: 'Conflicto con el estado actual',
  429: 'Demasiados intentos'
}
const errors = (...codes: number[]) =>
  Object.fromEntries(codes.map((code) => [code, ok(DESCRIPTIONS[code], ref('Error'))]))

const auth = [{ bearerAuth: [] }]
const dateTime = { type: 'string', format: 'date-time', example: '2030-01-15T10:00:00Z' }
const id = { type: 'integer', example: 1 }
const spaceType = { type: 'string', enum: ['INDIVIDUAL_DESK', 'PRIVATE_ROOM', 'ENTERPRISE_SUITE'] }
const plan = { type: 'string', enum: ['BASIC', 'PRO', 'ENTERPRISE'] }
const money = { type: 'string', description: 'Decimal como texto', example: '12.5' }

const spaceInput = {
  name: { type: 'string', example: 'Sala Norte' },
  type: spaceType,
  capacity: { type: 'integer', minimum: 1, example: 4 },
  pricePerHour: { type: 'number', minimum: 0, maximum: 1000000, multipleOf: 0.01, example: 12.5 },
  location: { type: 'string', description: 'Sede', example: 'Centro' }
}

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'SpaceHub API',
    version: '1.0.0',
    description:
      'Espacios, reservas y membresías de coworking. Para probar los endpoints protegidos, ' +
      'copiá el token de /api/auth/login en el botón Authorize.'
  },
  tags: ['Auth', 'Spaces', 'Reservations', 'Memberships', 'GraphQL', 'Status'].map((name) => ({ name })),
  paths: {
    '/': {
      get: {
        tags: ['Status'],
        summary: 'Estado del servidor',
        responses: { 200: ok('Funcionando', ref('Status')) }
      }
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Registrar un usuario (rol MEMBER, membresía BASIC)',
        requestBody: body('RegisterInput'),
        responses: { 201: ok('Usuario creado', ref('AuthResponse')), ...errors(400, 409, 429) }
      }
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Iniciar sesión',
        requestBody: body('LoginInput'),
        responses: { 200: ok('Sesión iniciada', ref('AuthResponse')), ...errors(400, 401, 429) }
      }
    },
    '/api/spaces': {
      get: {
        tags: ['Spaces'],
        summary: 'Listar espacios activos',
        parameters: [
          query('type', spaceType),
          query('minCapacity', { type: 'integer', minimum: 1 }),
          query('location', { type: 'string' }, 'Sede exacta'),
          query('startTime', dateTime, 'Solo espacios libres en el rango. Requiere endTime'),
          query('endTime', dateTime, 'Requiere startTime')
        ],
        responses: { 200: ok('Espacios', list('Space')), ...errors(400) }
      },
      post: {
        tags: ['Spaces'],
        summary: 'Crear un espacio (admin)',
        security: auth,
        requestBody: body('CreateSpaceInput'),
        responses: { 201: ok('Espacio creado', ref('Space')), ...errors(400, 401, 403) }
      }
    },
    '/api/spaces/{id}': {
      parameters: [idParam('id')],
      get: {
        tags: ['Spaces'],
        summary: 'Ver un espacio activo',
        responses: { 200: ok('Espacio', ref('Space')), ...errors(400, 404) }
      },
      put: {
        tags: ['Spaces'],
        summary: 'Editar un espacio (admin). Solo cambia los campos enviados',
        security: auth,
        requestBody: body('UpdateSpaceInput'),
        responses: { 200: ok('Espacio actualizado', ref('Space')), ...errors(400, 401, 403, 404) }
      },
      delete: {
        tags: ['Spaces'],
        summary: 'Desactivar un espacio (admin). Conserva sus reservas',
        security: auth,
        responses: { 200: ok('Espacio desactivado', ref('Message')), ...errors(400, 401, 403, 404) }
      }
    },
    '/api/reservations': {
      get: {
        tags: ['Reservations'],
        summary: 'Listar reservas: las propias, o todas si es admin',
        security: auth,
        responses: { 200: ok('Reservas', list('BookingDetail')), ...errors(401) }
      },
      post: {
        tags: ['Reservations'],
        summary: 'Crear una reserva',
        description: 'El precio se calcula por la duración. Da 409 si el horario se cruza con otra reserva activa.',
        security: auth,
        requestBody: body('CreateBookingInput'),
        responses: { 201: ok('Reserva creada', ref('Booking')), ...errors(400, 401, 404, 409) }
      }
    },
    '/api/reservations/{id}': {
      parameters: [idParam('id')],
      get: {
        tags: ['Reservations'],
        summary: 'Ver una reserva propia (o cualquiera si es admin)',
        security: auth,
        responses: { 200: ok('Reserva', ref('BookingDetail')), ...errors(400, 401, 404) }
      }
    },
    '/api/reservations/{id}/cancel': {
      parameters: [idParam('id')],
      patch: {
        tags: ['Reservations'],
        summary: 'Cancelar una reserva propia (o cualquiera si es admin)',
        description: 'Da 409 si ya estaba cancelada o si ya empezó.',
        security: auth,
        responses: { 200: ok('Reserva cancelada', ref('Booking')), ...errors(400, 401, 404, 409) }
      }
    },
    '/api/memberships': {
      get: {
        tags: ['Memberships'],
        summary: 'Listar membresías vigentes (admin)',
        security: auth,
        responses: { 200: ok('Membresías', list('MembershipDetail')), ...errors(401, 403) }
      }
    },
    '/api/memberships/{userId}': {
      parameters: [idParam('userId')],
      patch: {
        tags: ['Memberships'],
        summary: 'Cambiar el plan de un usuario sin modificar sus fechas (admin)',
        security: auth,
        requestBody: body('UpdateMembershipInput'),
        responses: { 200: ok('Membresía actualizada', ref('Membership')), ...errors(400, 401, 403, 404) }
      }
    },
    '/api/memberships/{userId}/renew': {
      parameters: [idParam('userId')],
      post: {
        tags: ['Memberships'],
        summary: 'Renovar la membresía de un usuario (admin)',
        description:
          'Si está vigente, suma un período a la fecha de vencimiento. Si venció, empieza uno nuevo desde hoy. Mantiene el plan.',
        security: auth,
        responses: { 200: ok('Membresía renovada', ref('Membership')), ...errors(400, 401, 403, 404) }
      }
    },
    '/api/graphql': {
      post: {
        tags: ['GraphQL'],
        summary: 'Consultas GraphQL',
        description:
          'Consultas: spaces, space, occupiedSlots y occupancyAnalytics (admin). Los errores traen un código en ' +
          'extensions.code: BAD_USER_INPUT, UNAUTHENTICATED, FORBIDDEN o INTERNAL_SERVER_ERROR. La suscripción ' +
          'spaceAvailabilityChanged usa WebSocket en esta misma ruta (protocolo graphql-transport-ws).',
        security: [{}, ...auth],
        requestBody: body('GraphQLInput'),
        responses: {
          200: ok('Resultado. Los errores de los resolvers vienen en "errors"', ref('GraphQLResponse')),
          400: ok('Consulta inválida', ref('GraphQLResponse')),
          401: ok('El token enviado no es válido o venció', ref('GraphQLResponse'))
        }
      }
    }
  },
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: { type: 'string' },
          details: {
            type: 'array',
            description: 'Solo en errores de validación',
            items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } }
          }
        }
      },
      Status: { type: 'object', properties: { status: { type: 'string' }, message: { type: 'string' } } },
      Message: { type: 'object', properties: { message: { type: 'string' } } },
      User: {
        type: 'object',
        properties: {
          id,
          name: { type: 'string', example: 'Ana' },
          email: { type: 'string', format: 'email' },
          role: { type: 'string', enum: ['MEMBER', 'ADMIN'] }
        }
      },
      RegisterInput: {
        type: 'object',
        required: ['name', 'email', 'password'],
        properties: {
          name: { type: 'string', example: 'Ana' },
          email: { type: 'string', format: 'email', example: 'ana@example.com' },
          password: { type: 'string', minLength: 8, description: 'Máximo 72 bytes', example: 'password123' }
        }
      },
      LoginInput: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'ana@example.com' },
          password: { type: 'string', example: 'password123' }
        }
      },
      AuthResponse: { type: 'object', properties: { user: ref('User'), token: { type: 'string' } } },
      CreateSpaceInput: { type: 'object', required: Object.keys(spaceInput), properties: spaceInput },
      UpdateSpaceInput: { type: 'object', properties: { ...spaceInput, isActive: { type: 'boolean' } } },
      Space: {
        type: 'object',
        properties: {
          id,
          ...spaceInput,
          pricePerHour: money,
          isActive: { type: 'boolean' },
          createdAt: dateTime,
          updatedAt: dateTime
        }
      },
      CreateBookingInput: {
        type: 'object',
        required: ['spaceId', 'startTime', 'endTime'],
        properties: {
          spaceId: id,
          startTime: { ...dateTime, description: 'Futura y con zona horaria' },
          endTime: { ...dateTime, example: '2030-01-15T12:00:00Z', description: 'Posterior a startTime' }
        }
      },
      Booking: {
        type: 'object',
        properties: {
          id,
          userId: id,
          spaceId: id,
          startTime: dateTime,
          endTime: dateTime,
          status: { type: 'string', enum: ['PENDING', 'CONFIRMED', 'CANCELLED'] },
          totalPrice: money,
          createdAt: dateTime,
          updatedAt: dateTime
        }
      },
      BookingDetail: {
        allOf: [ref('Booking'), { type: 'object', properties: { user: ref('User'), space: ref('Space') } }]
      },
      UpdateMembershipInput: { type: 'object', required: ['plan'], properties: { plan } },
      Membership: {
        type: 'object',
        properties: { id, userId: id, plan, startDate: dateTime, endDate: dateTime, createdAt: dateTime, updatedAt: dateTime }
      },
      MembershipDetail: {
        allOf: [ref('Membership'), { type: 'object', properties: { user: ref('User') } }]
      },
      GraphQLInput: {
        type: 'object',
        required: ['query'],
        properties: {
          query: { type: 'string', example: '{ spaces { id name location pricePerHour } }' },
          variables: { type: 'object' }
        }
      },
      GraphQLResponse: {
        type: 'object',
        properties: {
          data: { type: 'object', nullable: true },
          errors: { type: 'array', items: {
              type: 'object',
              properties: {
                message: { type: 'string' },
                extensions: { type: 'object', properties: { code: { type: 'string', example: 'FORBIDDEN' } } }
              }
            }
          }
        }
      }
    }
  }
}
