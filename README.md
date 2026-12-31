# SpaceHub API 🏢

REST API for managing coworking spaces, bookings, and memberships. Built with Node.js, Express, TypeScript, and PostgreSQL.

---

## Tech Stack 🛠️

- **Runtime:** Node.js
- **Framework:** Express.js
- **Language:** TypeScript
- **Database:** PostgreSQL
- **ORM:** Prisma
- **API:** REST + GraphQL

---

## Prerequisites 📋

- Node.js v18+
- PostgreSQL running locally or via a remote connection
- A PostgreSQL database created for this project

---

## Getting Started 🚀

### 1. Install dependencies

```bash
npm install
```

### 2. Set up environment variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

Open `.env` and update the variables:

```env
DATABASE_URL="postgresql://<user>:<password>@localhost:5432/<database_name>"
JWT_SECRET="<at least 32 characters>"
PORT=3000
```

`JWT_SECRET` is the private key the server uses to sign tokens on login and verify them on every protected request. It must have at least 32 characters or the server will not start. You can generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 3. Run migrations

Make sure PostgreSQL is running, then apply the migrations and generate the Prisma client:

```bash
npx prisma migrate deploy
npx prisma generate
```

This creates the database if it doesn't exist. If your PostgreSQL user does not have `CREATE DATABASE` permissions, create it manually first:

```bash
psql -U <user> -c "CREATE DATABASE <database_name>;"
```

The second migration keeps existing data: it converts roles, plans, statuses, space types and prices to the new column types, and sets `location` to `Sin asignar` on existing spaces, so update it afterwards. It stops without changing anything if it finds a value it cannot convert (for example, a space type other than individual desk, private room or enterprise suite) or active bookings that overlap. In that case fix the data, run `npx prisma migrate resolve --rolled-back 20261011005818_corregir_esquema` and deploy again. This query lists the overlapping bookings:

```sql
SELECT a.id, b.id FROM "Booking" a
JOIN "Booking" b ON a."spaceId" = b."spaceId" AND a.id < b.id
  AND a."startTime" < b."endTime" AND b."startTime" < a."endTime"
WHERE a.status <> 'canceled' AND b.status <> 'canceled';
```

### 4. Start the development server

```bash
npm run dev
```

The server will be available at `http://localhost:3000`.

### 5. Create an admin

Every registered user starts as `MEMBER` with an active `BASIC` membership. Create the first admin with:

```bash
npm run seed
```

It uses `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`. By default, for local development only, they are `admin@spacehub.com` / `admin12345`.

---

## Available Scripts 📜

| Script | Description |
|--------|-------------|
| `npm run dev` | Start server in development mode with hot reload |
| `npm run build` | Compile TypeScript to JavaScript |
| `npm start` | Start compiled production server |
| `npm run seed` | Create the admin user |
| `npm run watch:availability` | Print availability changes in real time |
| `npm run test:api` | Run the Bruno collection against the running server |

---

## API Endpoints 📡

Interactive OpenAPI documentation is available at `http://localhost:3000/api/docs` while the server is running.

### Auth

| Method | Path | Description | Auth required |
|--------|------|-------------|---------------|
| `POST` | `/api/auth/register` | Register a new user | No |
| `POST` | `/api/auth/login` | Log in and receive a JWT token | No |

### Spaces

| Method | Path | Description | Auth required |
|--------|------|-------------|---------------|
| `GET` | `/api/spaces` | List active spaces (supports filters) | No |
| `GET` | `/api/spaces/:id` | Get a single space by ID | No |
| `POST` | `/api/spaces` | Create a new space | Admin |
| `PUT` | `/api/spaces/:id` | Update a space | Admin |
| `DELETE` | `/api/spaces/:id` | Deactivate a space | Admin |

`GET /api/spaces` accepts these optional filters: `type` (`INDIVIDUAL_DESK`, `PRIVATE_ROOM`, `ENTERPRISE_SUITE`), `minCapacity`, `location`, and `startTime` + `endTime` (only spaces free in that range).

### Bookings

| Method | Path | Description | Auth required |
|--------|------|-------------|---------------|
| `POST` | `/api/reservations` | Create a booking | Member |
| `GET` | `/api/reservations` | List bookings | Member / Admin |
| `GET` | `/api/reservations/:id` | Get a single booking | Member / Admin |
| `PATCH` | `/api/reservations/:id/cancel` | Cancel a booking | Member / Admin |

Members can only see and cancel their own bookings. A booking cannot be cancelled once it has started, not even by an admin, so past revenue does not change. Dates must be ISO 8601 with a time zone, e.g. `2027-01-15T10:00:00Z`.

### Memberships

| Method | Path | Description | Auth required |
|--------|------|-------------|---------------|
| `GET` | `/api/memberships` | List active memberships | Admin |
| `PATCH` | `/api/memberships/:userId` | Update a user's membership plan | Admin |
| `POST` | `/api/memberships/:userId/renew` | Renew a user's membership | Admin |

Updating a plan (`BASIC`, `PRO`, `ENTERPRISE`) does not change its dates. Renewing adds `MEMBERSHIP_DURATION_DAYS` days (30 by default) to an active membership, or starts a new period today if it already expired.

> Requests to protected endpoints must include an `Authorization: Bearer <token>` header.

---

## Authentication 🔐

Most endpoints require a JWT token. Here's the full flow:

**1. Register or log in to get a token:**

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "yourpassword"
}
```

The response includes a `token` field:

```json
{
  "user": { "id": 1, "name": "Jane Doe", "email": "user@example.com", "role": "MEMBER" },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**2. Include the token in subsequent requests:**

```http
GET /api/reservations
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

The token must be sent in the `Authorization` header using the `Bearer` scheme. Requests to protected endpoints without a valid token will receive a `401 Unauthorized` response.

---

## GraphQL 📊

A GraphQL endpoint is available at `/api/graphql` with an interactive GraphiQL playground.

| Query | Description | Auth required |
|-------|-------------|---------------|
| `spaces` | Active spaces, with the same filters as REST | No (bookings only for admins) |
| `space` | A single space | No (bookings only for admins) |
| `occupiedSlots` | Booked time slots in a range, without personal data | No |
| `occupancyAnalytics` | Occupancy, revenue, expiring memberships and top users | Admin |

`occupancyAnalytics` measures booked hours over available hours (24 hours a day) for active spaces between `from` and `to`. By default it covers the last 30 days:

```graphql
{
  occupancyAnalytics(from: "2030-01-01T00:00:00Z", to: "2030-02-01T00:00:00Z") {
    occupancyRate
    occupancyByLocation { name occupiedHours availableHours occupancyRate }
    occupancyByType { name occupancyRate }
    revenueByPeriod(period: MONTH) { periodStart revenue }
    membershipsExpiringSoon { user { name email } plan endDate }
    topUsers { user { name email } bookingCount }
  }
}
```

### Errors

Each error has a code in `extensions.code`: `BAD_USER_INPUT`, `UNAUTHENTICATED`, `FORBIDDEN` or `INTERNAL_SERVER_ERROR`. Requests without a token are anonymous, but an invalid or expired token is rejected with `401` (over WebSocket, the connection closes with code `4401`).

### Real-time availability

Load the current state with `occupiedSlots`, then subscribe to know when a slot is booked or released, or when a space is activated or deactivated. In the last two cases `startTime` and `endTime` are `null` because the change affects the whole space.

```graphql
query {
  occupiedSlots(spaceId: 1, startTime: "2030-01-15T00:00:00Z", endTime: "2030-01-16T00:00:00Z") {
    startTime
    endTime
  }
}

subscription {
  spaceAvailabilityChanged(spaceId: 1) { spaceId available reason startTime endTime }
}
```

It uses WebSocket (`graphql-transport-ws` protocol) at `ws://localhost:3000/api/graphql`. This version of the GraphiQL playground does not support subscriptions, so use any `graphql-ws` client.

To try it, run this in a second terminal and then create or cancel a booking (the space ID is optional):

```bash
npm run watch:availability -- 1
```

---

## API Tests with Bruno 🧪

The `bruno/` folder has successful and failing requests for every endpoint. With the server running and the admin created:

```bash
npm run test:api
```

The URL and admin credentials are in `bruno/environments/local.bru`. You can also open the folder in the [Bruno](https://www.usebruno.com) app. Each run creates two users and a space in the database, and deactivates the space at the end.

---

## Project Structure 📁

```
bruno/                    # API test collection
prisma/                   # Schema and migrations
src/
├── index.ts              # Entry point
├── config/
│   └── env.ts            # Environment validation
├── docs/
│   └── openapi.ts        # OpenAPI specification
├── graphql/
│   ├── errors.ts         # Error format and codes
│   ├── resolvers.ts
│   ├── schema.graphql
│   └── server.ts         # HTTP and WebSocket setup
├── lib/
│   ├── errors.ts         # Application errors
│   ├── jwt.ts            # Sign and verify tokens
│   ├── membership.ts     # Membership period
│   ├── prisma.ts         # Prisma client instance
│   ├── pubsub.ts         # Real-time events
│   └── validation.ts     # Shared validation helpers
├── middleware/
│   ├── auth.middleware.ts
│   └── error.middleware.ts
├── routes/
│   ├── auth.routes.ts
│   ├── spaces.routes.ts
│   ├── reservations.routes.ts
│   └── memberships.routes.ts
├── scripts/
│   ├── seed.ts           # Creates the admin
│   └── watch-availability.ts  # Subscription example
├── services/             # Business logic shared by REST and GraphQL
│   ├── analytics.service.ts
│   ├── memberships.service.ts
│   ├── reservations.service.ts
│   └── spaces.service.ts
└── types/
    ├── express.d.ts
    └── index.ts
```
