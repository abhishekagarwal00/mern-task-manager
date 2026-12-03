# TaskFlow — MERN Task Management App

A full-stack task manager: register/login with JWT, then create, edit, filter and move tasks across a
three-column kanban board (To do / In progress / Done) with drag-and-drop, due dates and overdue indicators.

**Stack:** MongoDB (Mongoose) · Express.js · React 18 (Vite) · Node.js · JWT · bcrypt · Docker · Google Cloud Run

| Sign in | Dashboard |
|---|---|
| ![Login](docs/screenshots/login-desktop.png) | ![Dashboard](docs/screenshots/dashboard-desktop.png) |

<details><summary>Sign-up and mobile screenshots</summary>

| Sign up (desktop) | Login (mobile) | Sign up (mobile) | Dashboard (mobile) |
|---|---|---|---|
| ![Signup](docs/screenshots/signup-desktop.png) | ![Login mobile](docs/screenshots/login-mobile.png) | ![Signup mobile](docs/screenshots/signup-mobile.png) | ![Dashboard mobile](docs/screenshots/dashboard-mobile.png) |

</details>

## Features
- Register / sign in with JWT; every task is scoped to its owner
- Kanban board with **drag-and-drop between columns** (plus Start / Back buttons for keyboard and touch)
- **Due dates** with overdue / due today / due soon indicators and an "overdue only" filter
- Search, priority filter, sorting (undated tasks always sort last by due date)
- Optimistic updates with per-card rollback, loading / error / empty states
- Responsive layout (desktop split-screen auth, single-column mobile board, 44px touch targets)

## Project structure
```
taskflow/
├── server/                  # Express REST API
│   ├── app.js               # builds the Express app (no DB, no listen) -> testable
│   ├── server.js            # entry: validate env, connect DB, listen, graceful shutdown
│   ├── config/              # db.js, env.js (startup validation)
│   ├── models/              # User, Task (Mongoose schemas)
│   ├── controllers/         # auth, tasks
│   ├── routes/              # URL -> controller mapping
│   ├── middleware/          # JWT protect, central error handler
│   ├── utils/validate.js    # dependency-free request validators
│   └── tests/               # unit + integration tests (node:test)
├── client/                  # React SPA (Vite)
│   └── src/ (pages, components, context, utils, api.js)
├── docs/                    # ARCHITECTURE.md, screenshots
├── .github/workflows/ci.yml # CI
├── Dockerfile · docker-compose.yml
└── INTERVIEW_GUIDE.md
```
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for diagrams and design decisions.

## Run locally
Prerequisites: Node 18+ (CI uses 20), and MongoDB running locally **or** a free MongoDB Atlas cluster.

```bash
npm run install:all
cp server/.env.example server/.env      # then set MONGO_URI and JWT_SECRET
npm run dev:server                       # terminal 1 -> http://localhost:5000
npm run dev:client                       # terminal 2 -> http://localhost:5173
```
Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

### With Docker
```bash
JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))") docker compose up --build
# -> http://localhost:8080  (app + MongoDB)
```

## Testing
```bash
npm test                 # server tests, then client tests
npm run test:server      # needs a MongoDB (default mongodb://127.0.0.1:27017)
npm run test:client      # no database needed
npm run build            # frontend production build
```
- **Server (37 tests):** validators, env validation, auth, task CRUD, cross-user isolation (authorization),
  filters/pagination/sort, JWT edge cases (expired, wrong secret, `alg: none`, deleted user), security headers,
  CORS, malformed/oversized bodies and login rate limiting. They run against a **real MongoDB**; set
  `MONGO_URI_TEST` to use another server. Each test file uses its own `taskflow_test_*` database and the helper
  refuses to touch any database whose name does not contain `test`.
- **Client (7 tests):** due-date / overdue logic using Node's built-in runner (no extra dependencies).
  Run with different zones to check timezone handling: `TZ=America/Los_Angeles npm run test:client`.
- **Not covered by automated tests:** React components and browser flows (drag-and-drop, responsive layout).
  These were checked manually in Chrome during the upgrade but there is no committed browser test suite.
- **CI:** `.github/workflows/ci.yml` runs server tests (with a MongoDB service), client tests + build, and a Docker build.

## API
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | /api/auth/register | – | create account (password 8–72 chars), returns JWT |
| POST | /api/auth/login | – | log in, returns JWT |
| GET | /api/auth/me | ✔ | current user |
| GET | /api/tasks | ✔ | list (query: status, priority, search, sort, page, limit) |
| GET | /api/tasks/stats | ✔ | counts per status |
| POST | /api/tasks | ✔ | create task |
| PUT | /api/tasks/:id | ✔ | partial update |
| DELETE | /api/tasks/:id | ✔ | delete task |

Errors are JSON `{ "message": "..." }` with accurate codes: 400 validation, 401 auth, 404 not found,
409 duplicate email, 413 body too large, 429 rate limited.

```bash
curl -X POST localhost:5000/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Abhishek","email":"a@test.com","password":"secret123"}'
```

## Security notes
- Passwords hashed with bcrypt (cost 12); passwords of 8–72 characters; existing hashes and older shorter passwords keep working.
- JWT is pinned to HS256 and kept in `localStorage` (a deliberate trade-off). Because any XSS could read it,
  the server sends a strict **Content-Security-Policy** (no inline/remote scripts) and React escapes all output.
  Tokens cannot be revoked before expiry (`JWT_EXPIRES_IN`, default 1d); httpOnly cookies are the next step.
- Strict type validation on every input (rejects `{"$gt": ""}`-style payloads), whitelisted fields, regex-escaped search.
- Every task query filters by owner; other users' tasks return 404.
- Login/register rate limit (20 per 15 min per IP) + general API limit; equal response and timing for unknown email vs wrong password.
- CORS sends no headers unless `CLIENT_ORIGIN` is set; startup fails fast if `JWT_SECRET` is missing (or < 32 chars in production).
- Docker image runs as a non-root user.

## Deploy to Google Cloud Run
1. Create a free **MongoDB Atlas** cluster, add a database user, and allow network access
   (for Cloud Run use `0.0.0.0/0` while learning; tighten later). Copy the connection string.
2. Install the gcloud CLI, then:
```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

gcloud run deploy taskflow \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,MONGO_URI=<atlas-uri>,JWT_SECRET=<32+ char random string>"
```
3. Cloud Run prints a public HTTPS URL — that's your live app.
4. Better practice: store secrets in **Secret Manager** and use `--set-secrets` instead of `--set-env-vars`.

**Environment variables**

| Variable | Required | Notes |
|---|---|---|
| `MONGO_URI` | yes | MongoDB / Atlas connection string |
| `JWT_SECRET` | yes | **32+ characters in production** (server refuses to start otherwise) |
| `NODE_ENV` | prod | `production` (set in the Dockerfile) |
| `PORT` | no | Cloud Run injects it; Dockerfile default 8080 |
| `JWT_EXPIRES_IN` | no | default `1d` (e.g. `1h`, `12h`, `7d`) |
| `CLIENT_ORIGIN` | no | only if the frontend is on another origin; comma-separated |
| `AUTH_RATE_LIMIT_MAX` | no | login/register attempts per IP per 15 min (default 20) |
| `MONGO_URI_TEST` | tests | MongoDB server for `npm test` (default local) |

## Known limitations
- Drag-and-drop moves cards **between** columns; order **within** a column is not saved. It uses native HTML5 drag events,
  which are unreliable on touch screens — use the Start/Back buttons on phones.
- The board loads up to 100 tasks per request and shows a notice when more match.
- Fonts load from Google Fonts (allowed by the CSP); the app falls back to system fonts if blocked.
- No password reset, email verification or token revocation.

## Git workflow
```bash
git init && git add . && git commit -m "feat: initial MERN task manager"
git branch -M main
git remote add origin https://github.com/<you>/taskflow.git && git push -u origin main
```
Use feature branches (`feature/task-filters`) and conventional commit messages (`feat:`, `fix:`, `docs:`).
