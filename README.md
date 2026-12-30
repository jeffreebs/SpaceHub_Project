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

> The second migration adds a required `location` to `Space`, so it fails on a database that already has spaces.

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

Members can only see and cancel their own bookings. Dates must be ISO 8601 with a time zone, e.g. `2027-01-15T10:00:00Z`.

### Memberships

| Method | Path | Description | Auth required |
|--------|------|-------------|---------------|
| `GET` | `/api/memberships` | List all memberships | Admin |
| `PATCH` | `/api/memberships/:userId` | Update a user's membership plan | Admin |

Updating a plan (`BASIC`, `PRO`, `ENTERPRISE`) starts a new period of `MEMBERSHIP_DURATION_DAYS` days (30 by default).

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

Supports queries for spaces, individual space details with bookings, and occupancy analytics. Spaces are public; their bookings and the occupancy analytics require an admin token in the `Authorization: Bearer <token>` header.

`occupancyAnalytics` includes current occupancy (total, by location and by type) and confirmed revenue grouped by `DAY`, `WEEK`, `MONTH` or `YEAR`:

```graphql
{
  occupancyAnalytics {
    occupancyRate
    occupancyByLocation { name occupiedSpaces totalSpaces occupancyRate }
    occupancyByType { name occupancyRate }
    revenueByPeriod(period: MONTH, from: "2030-01-01T00:00:00Z") { periodStart revenue }
  }
}
```

### Real-time availability

Subscribe to know when a time slot is booked or released. It uses WebSocket (`graphql-transport-ws` protocol) at `ws://localhost:3000/api/graphql`. This version of the GraphiQL playground does not support subscriptions, so use any `graphql-ws` client:

```graphql
subscription {
  spaceAvailabilityChanged(spaceId: 1) { spaceId startTime endTime available }
}
```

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

The URL and admin credentials are in `bruno/environments/local.bru`. You can also open the folder in the [Bruno](https://www.usebruno.com) app. Each run creates a user and a space in the database, and deactivates the space at the end.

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
│   ├── resolvers.ts
│   └── schema.graphql
├── lib/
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
└── types/
    ├── express.d.ts
    └── index.ts
```
