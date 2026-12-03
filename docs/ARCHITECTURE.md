# TaskFlow architecture

## System overview
One deployable unit: in production Express serves both the JSON API and the built React app, so there is a single
origin (no CORS) and a single Cloud Run service. In development Vite serves the client and proxies `/api` to Express.

```mermaid
flowchart LR
  B["Browser<br/>React SPA"] -- "HTTPS, JSON<br/>Authorization: Bearer JWT" --> E
  subgraph E["Express server (Cloud Run container)"]
    direction TB
    M["helmet + CSP · CORS · rate limits · JSON parser (10kb)"] --> R
    R["/api/auth · /api/tasks"] --> P["protect (JWT)"]
    P --> C["controllers + validators"]
    C --> MD["Mongoose models"]
    ST["static React build<br/>(production only)"]
  end
  MD --> DB[("MongoDB Atlas")]
  E -- "static files" --> B
```

## Request lifecycle (authenticated)
```mermaid
sequenceDiagram
  participant UI as React
  participant API as Express
  participant DB as MongoDB
  UI->>API: PUT /api/tasks/:id {status} + Bearer token
  API->>API: rate limit, parse JSON, protect (verify HS256 JWT)
  API->>DB: find user by id
  API->>API: validate id and body (whitelist, types, enums)
  API->>DB: findOneAndUpdate({_id, user: req.user._id})
  DB-->>API: task or null
  API-->>UI: 200 task | 400 invalid | 401 | 404 (not yours or missing)
```

## Data model
```mermaid
erDiagram
  USER ||--o{ TASK : owns
  USER { ObjectId _id string name string email "unique, lowercase" string password "bcrypt hash, select:false" }
  TASK { ObjectId user "indexed" string title "1-120" string description "<=1000" string status "todo|in-progress|done" string priority "low|medium|high" Date dueDate "UTC midnight, nullable" }
```
Compound index `{user, status, createdAt}` supports the main list query.

## Backend layers
| Layer | Responsibility |
|---|---|
| `app.js` | assemble middleware and routes; no side effects, so tests can start it on a random port |
| `server.js` | validate env, connect DB, listen, handle SIGTERM |
| `routes/` | URL mapping, id validation (`router.param`) |
| `middleware/auth.js` | verify JWT (algorithm pinned), load user |
| `controllers/` | business logic; always scope task queries by owner |
| `utils/validate.js` | type/enum/length validation, returns clean values or a message |
| `middleware/error.js` | maps known errors to status codes; hides internals for 5xx |

## Frontend structure
```mermaid
flowchart TD
  App --> AuthContext
  App --> Auth["pages/Auth (login + signup)"]
  App --> PR[ProtectedRoute] --> Dash["pages/Dashboard<br/>state, fetch, optimistic moves"]
  Dash --> Board["components/Board<br/>columns + drop targets"] --> Card["components/TaskCard<br/>draggable, due badge"]
  Dash --> Form["components/TaskForm (modal)"]
  Dash --> Dates["utils/dates.js<br/>timezone-safe due logic"]
```

### Drag-and-drop
Native HTML5 events (no library). `TaskCard` is `draggable` and stores the task id in `dataTransfer`; each column in
`Board` handles `dragover`/`drop`. `Dashboard.move` updates the card optimistically, sends `PUT {status}`, and on failure
restores **only that task's** previous status. The Start/Back buttons call the same `move`, giving keyboard and touch access.

### Due dates
A due date is a calendar day, stored as UTC midnight. `utils/dates.js` reads the `YYYY-MM-DD` part and compares it
with the user's **local** calendar day, avoiding off-by-one errors for users west of UTC.

## Security layers
| Threat | Mitigation |
|---|---|
| Credential guessing | strict rate limit on login/register, bcrypt cost 12, uniform error + timing |
| NoSQL operator injection | strict type validation; regex-escaped search; enum filters |
| Mass assignment | validators return only whitelisted fields; owner set server-side |
| Cross-user access | every query filters by `user`; foreign ids yield 404 |
| XSS stealing the token | CSP (`script-src 'self'`), React output escaping |
| Token forgery | HS256 pinned; `JWT_SECRET` required, 32+ chars in production |
| Cross-origin abuse | no CORS headers unless `CLIENT_ORIGIN` is set |
| Information leakage | generic 5xx messages, no Mongoose cast details, no URL echo on 404 |
| Container | non-root user, prod-only dependencies |

## Key decisions
- **JWT in localStorage** (kept by choice): simple and works with the SPA; compensated by CSP. Trade-off: not revocable,
  readable by XSS. Next step would be httpOnly refresh-token cookies.
- **No validation library:** the rules are small, so ~100 lines of validators avoid a dependency.
- **Node's built-in test runner:** zero test dependencies; integration tests need only a MongoDB.
- **Native drag-and-drop:** no dependency; trade-off is no touch drag and no in-column ordering.
