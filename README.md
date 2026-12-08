# Sweety — Blood Glucose Tracker

Sweety is a small web app for tracking blood glucose readings. A user signs
up, logs in, and records up to four readings a day — one for each time slot:
**Morning (fasting)**, **After breakfast**, **After lunch** and **After
dinner**. The app shows three simple reports (daily, month-to-date and
monthly) with the highest, lowest and average reading.

This project was built for the Kenpath Junior Full Stack Developer
assessment. The stack is **Next.js + TypeScript + React** on the front end
and **Express.js + TypeScript + PostgreSQL** on the back end, exactly as
the assignment specifies.

## Project layout

```
sweety/
  README.md            this file
  .env.example         example settings for the server and the client
  docker-compose.yml   run everything (PostgreSQL + Redis + server + client)
  server/              the Express + PostgreSQL API
    sql/schema.sql     the database tables, as plain SQL
    sql/migration-002-doctor-role.sql   adds the role column to old databases
    src/               TypeScript source (app, routes, db, utils, seed)
    src/cache/         the Redis report cache (fails open when Redis is down)
    src/jobs/          the BullMQ report-warming queue and worker
    tests/             tests for the validation rules, report maths,
                       pagination, the cache, and the readings API
    Dockerfile         server image
  client/              the Next.js + React app
    app/               pages: readings, reports, log in, sign up, doctor
    components/        the reading form, the report card, the SVG chart
    lib/               API calls, types, client-side validation
    tests/             Vitest + React Testing Library tests
    Dockerfile         client image
```

## Bonus parts — all done

Every bonus part from the assessment is built:

1. **Pagination** — `GET /api/readings` takes `?page=` (default 1) and
   `?limit=` (default 20, max 100) and returns
   `{ readings, page, limit, total, totalPages }`. The dashboard's
   Reading history pages through all readings with Previous / Next.
2. **Charts** — a hand-written SVG line chart on the Reports page shows
   the month-to-date readings as a trend, one point per reading. No
   chart library: the chart only needs one line and a few labels, so
   plain SVG keeps the app light (see the Notes below). With no
   readings it shows a friendly message instead of crashing.
3. **Docker** — `server/Dockerfile`, `client/Dockerfile` and
   `docker-compose.yml` (postgres, redis, server, client). See
   "How to run with Docker" below. Docker was not available on the
   machine this was built on, so a real `docker compose up` run has
   not been verified here — the compose file was checked by parsing
   it, and the Dockerfiles by careful review.
4. **Frontend tests** — Vitest + React Testing Library + jsdom in the
   client (devDependencies only). They check the exact validation
   messages, the reading form showing a validation error, and the
   report card's stats display and empty state. Run with
   `cd client && npm test`.
5. **Redis caching** — report responses are cached in Redis for 5
   minutes, keyed by user + report type + date range, and a user's
   cached reports are dropped whenever their readings change. If
   Redis is down or `REDIS_URL` is unset, the API logs a short
   warning and reads from the database instead — a request never
   fails because of Redis.
6. **BullMQ background jobs** — a `report-cache` queue with a job that
   warms (rebuilds) a user's cached reports after a reading changes.
   The worker lives in the server (`src/jobs/worker.ts`) and starts
   with it. Enqueueing never breaks a request, and without Redis the
   server still starts and serves requests normally.
7. **Doctor role** — users have a `role` (`patient` by default,
   `doctor`). Sign up lets you pick one. A doctor looks a patient up
   by email on the `/doctor` page and views that patient's readings
   and daily report read-only. Doctors cannot add, edit or delete any
   patient's readings — the server refuses those writes with 403,
   not just the UI. Patients still only see their own data.

## How to run with Docker

You need Docker and Docker Compose. From the project root:

```bash
docker compose up --build
```

That starts PostgreSQL, Redis, the server and the client. Open
`http://localhost:3000` in your browser. The API is at
`http://localhost:5000`. The database keeps its data in a Docker
volume, so readings survive a restart. Stop everything with
`docker compose down` (add `-v` to delete the saved data too).

The demo accounts are not created automatically in Docker — run the
seed once the server is up:

```bash
docker compose exec server npm run seed
```

## How to install

You need **Node.js 18 or newer** and **PostgreSQL 14 or newer**.

```bash
# 1. Install the server's packages
cd server
npm install

# 2. Install the client's packages
cd ../client
npm install
```

## How to set up the database

### Option A — PostgreSQL on your own computer

```bash
# Install PostgreSQL (Ubuntu/Debian)
sudo apt-get install postgresql

# Create a database and a user for Sweety
sudo -u postgres psql -c "CREATE USER sweety WITH PASSWORD 'sweety';"
sudo -u postgres psql -c "CREATE DATABASE sweety OWNER sweety;"
```

### Option B — a free hosted database

Create a free PostgreSQL database on [Neon](https://neon.tech) or
[Supabase](https://supabase.com) (both have free tiers) and copy the
connection string they give you. It looks like
`postgres://<user>:<password>@<host>/<database>?sslmode=require`.

### Tell the server about the database

```bash
cd server
cp .env.example .env
```

Then open `server/.env` and set `DATABASE_URL` to your connection string:

```
PORT=5000
DATABASE_URL=postgres://sweety:sweety@localhost:5432/sweety
JWT_SECRET=change-this-to-a-long-random-secret
REDIS_URL=redis://localhost:6379
```

`REDIS_URL` is optional: without it (or when Redis is down) the API
works from the database and report warming is off. In Docker it is
`redis://redis:6379` (set by the compose file).

The server creates the `users` and `readings` tables itself the first time
it starts (see `server/src/db.ts`, `ensureSchema`). If you would rather
create them by hand, run:

```bash
psql "$DATABASE_URL" -f server/sql/schema.sql
```

### Create the demo account (optional, recommended)

```bash
cd server
npm run seed
```

This creates a demo user with sample readings:

- **Email:** demo@sweety.app
- **Password:** demo1234

and a demo doctor (no readings of their own, for trying the doctor's
read-only patient view):

- **Email:** doctor@sweety.app
- **Password:** demo1234

The sample data covers today (all four slots), the last few days, and the
previous month, so all three reports have something to show. Running the
seed again resets both demo accounts cleanly.

## How to run the server

```bash
cd server
npm run dev
```

The API listens at `http://localhost:5000`. A quick check that it is up:

```bash
curl http://localhost:5000/health
# {"status":"ok"}
```

For a production-style run instead: `npm run build && npm start`.

## How to run the client

```bash
cd client
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000` in your browser. Sign up, or log in with the
demo account above.

For a production-style run instead: `npm run build && npm start`.

## How to run the tests

```bash
cd server
npm test
```

The server tests check the reading validation rules (a value must be a
whole number from 40 to 600, a date cannot be in the future, only one
reading per slot per day, at most 4 readings per day), the report maths
(highest, lowest, average rounded to 1 decimal, count, and the empty
case), the pagination rules, and the report cache (with a small
in-memory fake instead of a real Redis). The readings API test runs
against the real PostgreSQL database: it creates a throwaway user with
25 readings, checks the paginated shape, then deletes the user again.
30 tests in total.

The client has tests too (Vitest + React Testing Library + jsdom):

```bash
cd client
npm test
```

They check the exact client-side validation messages, the reading form
showing a validation error, and the report card's stats display and
empty state, plus the chart's empty state. 17 tests in total.

To type-check everything, including the tests:

```bash
cd server
npm run typecheck
```

## The API

All `/api/readings` and `/api/reports` routes need a login token in the
header: `Authorization: Bearer <token>`.

| Method | Route | What it does |
| ------ | ----- | ------------ |
| POST | `/api/auth/signup` | Create an account. Body: `{ name, email, password, role? }` (`role` is `"patient"` or `"doctor"`, default `"patient"`). Returns `{ token, user }`. |
| POST | `/api/auth/login` | Log in. Body: `{ email, password }`. Returns `{ token, user }`. |
| GET | `/api/readings?date=YYYY-MM-DD&page=1&limit=20` | List my readings, one page at a time (optionally one day). Returns `{ readings, page, limit, total, totalPages }`. |
| POST | `/api/readings` | Add a reading. Body: `{ date, slot, value }`. |
| PUT | `/api/readings/:id` | Edit a reading. |
| DELETE | `/api/readings/:id` | Delete a reading. |
| GET | `/api/reports/daily?date=YYYY-MM-DD` | Report for one day, with its readings. |
| GET | `/api/reports/month-to-date?date=YYYY-MM-DD` | Report from the 1st of the month to the date. |
| GET | `/api/reports/monthly?date=YYYY-MM-DD` | Report for the whole previous month. |
| GET | `/api/doctor/patients?email=...` | (Doctors only.) Find a patient by email. Returns `{ id, name, email }`. |
| GET | `/api/doctor/patients/:id/readings?date=&page=&limit=` | (Doctors only.) A patient's readings, paged, read-only. |
| GET | `/api/doctor/patients/:id/reports/daily?date=YYYY-MM-DD` | (Doctors only.) A patient's daily report, read-only. |
| POST/PUT/DELETE | `/api/doctor/patients/:id/readings...` | Always 403 — doctors cannot change a patient's readings. |

Each report returns `{ startDate, endDate, stats, readings }`, where
`stats` is `{ highest, lowest, average, count }`. When there are no
readings, `highest`, `lowest` and `average` are `null` and `count` is `0`,
so the UI can show a friendly empty state instead of misleading zeros.

Validation errors return status `400` with the exact message from the
spec, for example:

- `"Please enter a glucose value."`
- `"Value must be between 40 and 600 mg/dl."`
- `"You already have an After lunch reading for this date."`
- `"You can add only 4 readings per day."`
- `"Date cannot be in the future."`

## Notes / assumptions

- **Database: PostgreSQL, exactly as Kenpath specified.** The data layer
  is plain SQL through `node-postgres` (`pg`), not an ORM — for a
  beginner, a small file with readable SQL is easier to follow than a
  generated client. The `UNIQUE (user_id, reading_date, slot)` rule in
  the schema is a second layer of protection for the one-reading-per-slot
  rule; the app checks it first and shows a friendly message.
- **Dates are plain calendar dates** (`YYYY-MM-DD`, no time of day).
  "Today" is worked out in the server's local timezone. Times are not
  stored because the four slots already say when a reading was taken.
- **Reports are worked out from one selected date.** Daily is that day,
  month-to-date is the 1st of the month to that date, and monthly is the
  whole previous month (for example, 15 Oct 2026 gives 1–30 Sep 2026).
- **Passwords are stored as bcrypt hashes**, never plain text. Login
  tokens (JWT) last 7 days.
- **The chart is hand-written SVG, not a chart library.** The Reports
  page only needs one line, a dot per reading and a few labels, so
  plain SVG does the job in a small component (`client/components/
  ReadingChart.tsx`) with no new dependency to install or keep up to
  date. With no readings it shows a friendly message, not a crash.
- **The Redis cache fails open.** Report responses are cached for 5
  minutes under `report:<userId>:<kind>:<startDate>:<endDate>`, and a
  user's cached reports are dropped whenever their readings change.
  When Redis is down or `REDIS_URL` is unset, the API logs one short
  warning and reads from PostgreSQL instead. A request never fails
  because of the cache.
- **The BullMQ job only warms the cache.** After a reading changes,
  the `report-cache` queue gets a `warm-reports` job (`{ userId, date
  }`) that rebuilds that user's daily, month-to-date and monthly
  reports into the cache. The worker (`server/src/jobs/worker.ts`)
  starts with the server and only runs when `REDIS_URL` is set.
  Enqueue failures are caught and logged — they never break the
  request that triggered them.
- **Doctor lookup by email is a deliberate shortcut.** A real product
  would need a proper patient-consent/invite flow (a patient agreeing
  to share their readings with a named doctor). Here, a doctor looks
  a patient up by email, because that is the identifier a doctor
  already has. The demo doctor is `doctor@sweety.app` / `demo1234`.
- **No pagination yet.** The readings list loads all of a user's
  readings; that is fine for a tracker used daily, and pagination is a
  natural next step (see below).
- **The demo accounts are deliberately fake** (`demo@sweety.app` /
  `demo1234` and `doctor@sweety.app` / `demo1234`) and only exist for
  trying the app.

## What I would improve with more time

- **Averages by slot** in the reports (for example, "your morning fasting
  average this month is 102"), which is what people actually use to spot
  patterns.
- **Reminders** — a gentle nudge when a slot for today is still missing.
