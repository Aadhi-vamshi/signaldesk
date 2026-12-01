# SignalDesk

> Engineering Incident & Delivery Management Platform

SignalDesk is a full-stack platform for reporting, investigating, resolving, and reviewing engineering incidents. It combines a FastAPI + PostgreSQL backend with a React + TypeScript frontend, an incident-focused dashboard, a due-date calendar, role-aware workflows, and a Docker-based local environment.

Repository: https://github.com/Aadhi-vamshi/signaldesk

Live Demo: https://signaldesk-frontend-production.up.railway.app

GitHub Actions: https://github.com/Aadhi-vamshi/signaldesk/actions/runs/46630984508

[![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 1. Project Overview

SignalDesk helps engineering teams manage service incidents from first report to resolution:

- Report an incident with severity, affected services, assignee, and optional due date.
- Search and filter incidents by status, severity, and free text.
- Move incidents through a clear lifecycle: **Open → Investigating → Resolved → Closed**.
- Record investigation notes, resolution notes, comments, and a permanent activity history.
- See live incident statistics, active critical work, and recently updated incidents on the dashboard.
- Review incidents by due date on a month calendar with direct links to incident details.
- Use role-based access for reporters, assigned engineers, and administrators.

The active product workflow is **incident management**. The original issue-tracker domain remains in the backend and frontend source for migration compatibility, but the dashboard, calendar, sidebar, and primary navigation are incident-focused.

### Problem Statement

Engineering teams often manage incidents in scattered chat threads, spreadsheets, and ad-hoc documents. This makes ownership, severity, investigation notes, resolution history, and delivery deadlines hard to track. SignalDesk centralizes that information in one authenticated application with a predictable workflow and an auditable history.

### Objectives

- Provide a single source of truth for engineering incidents.
- Make ownership and status transitions obvious.
- Preserve investigation and resolution context.
- Surface active and critical incidents quickly.
- Show delivery deadlines on a calendar.
- Keep access control and data integrity on the backend.
- Remain easy to run locally and deploy with containers.

---

## 2. Main Features

### Incident Management

- Create incidents with title, description, severity, affected services, assignee, and due date.
- List incidents with search, status filtering, and severity filtering.
- Open a detail view with description, metadata, notes, comments, activity history, and permission flags.
- Update incident details as the reporter or a superuser.
- Update status and workflow notes as the reporter, superuser, or assigned engineer.
- Resolve an incident and automatically record `resolved_at`.
- Reopen a resolved or closed incident.
- Delete an incident as the reporter or superuser; comments and activity history cascade.
- View a permanent activity trail for status, severity, assignment, note, and detail changes.

### Dashboard

- Incident counts by current status: Open, Investigating, Resolved, Closed.
- Active incidents prioritized by severity.
- Recently updated incidents.
- Critical active incident callout.
- Total/active/resolved-and-closed overview.
- Incident-specific empty state and navigation.

### Calendar

- Month grid built from incident due dates.
- Previous month, next month, and Today navigation.
- Severity-colored incident chips.
- Direct links from a calendar item to the incident detail page.
- Empty days for incidents without due dates.

### Authentication and Administration

- Email/password login with OAuth2 password flow and JWT bearer tokens.
- Self-service registration.
- Password change and password recovery flows.
- Superuser-only user administration: list, create, update, and delete users.
- Server-side authorization checks for every protected route.
- User deletion is blocked when the user is referenced by incident history, preserving audit records.

### Engineering

- Fully typed FastAPI backend using SQLModel and Pydantic.
- Alembic migrations for schema changes.
- Generated TypeScript API client from the backend OpenAPI schema.
- React 19, TanStack Router, TanStack Query, Vite, Tailwind CSS, and shadcn/ui.
- Docker Compose local stack with PostgreSQL, backend, frontend, Traefik, Adminer, and MailCatcher.
- Pytest backend tests, including dedicated incident coverage.
- Production frontend build with TypeScript checking and Vite.

---

## 3. Technology Stack

| Layer | Technologies |
| --- | --- |
| Backend | Python 3.14, FastAPI, SQLModel, Pydantic, Pydantic Settings |
| Database | PostgreSQL 18, SQLAlchemy, Alembic |
| Authentication | OAuth2 password flow, JWT, pwdlib password hashing |
| Frontend | React 19, TypeScript, Vite, TanStack Router, TanStack Query |
| UI | Tailwind CSS, shadcn/ui, Radix UI, Lucide icons |
| API Client | `@hey-api/openapi-ts` generated client |
| Local Environment | Docker, Docker Compose, Traefik, Adminer, MailCatcher |
| Testing | Pytest, FastAPI TestClient, Playwright |
| Tooling | uv, npm (or Bun for container builds), Biome, Ruff, GitHub Actions |

---

## 4. Architecture

```mermaid
flowchart LR
    subgraph Browser["Developer / Operator Browser"]
        UI["React SPA<br/>TanStack Router + Query"]
    end

    subgraph Frontend["Frontend Container"]
        NGINX["Nginx<br/>serves built SPA"]
    end

    subgraph Backend["Backend Container"]
        API["FastAPI<br/>/api/v1"]
        AUTH["JWT auth + permissions"]
        ORM["SQLModel / SQLAlchemy"]
        ALEMBIC["Alembic migrations"]
    end

    subgraph Data["Data Layer"]
        PG[("PostgreSQL 18<br/>app-db-data volume")]
    end

    subgraph Ops["Local Operations"]
        TRAEFIK["Traefik"]
        ADMINER["Adminer"]
        MAIL["MailCatcher"]
    end

    UI -->|HTTPS / HTTP| NGINX
    NGINX -->|static assets| UI
    UI -->|JSON over REST| API
    API --> AUTH
    API --> ORM
    ORM --> PG
    ALEMBIC -->|schema upgrades| PG
    TRAEFIK -.->|routes| NGINX
    TRAEFIK -.->|routes| API
    ADMINER -.->|DB admin| PG
    API -.->|SMTP in local dev| MAIL

    subgraph Railway["Railway Production"]
        RFRONT["Frontend service<br/>Nginx + built SPA"]
        RBACK["Backend service<br/>FastAPI + prestart migrations"]
        RDB[("Managed PostgreSQL")]
        RFRONT -->|VITE_API_URL| RBACK
        RBACK --> RDB
    end
```

### Request Flow

1. The browser loads the built React application from Nginx.
2. The frontend sends REST requests to the backend using the generated SDK.
3. The backend authenticates the bearer token, resolves permissions, validates the payload, and writes through SQLModel.
4. PostgreSQL stores users, incidents, comments, and activity history.
5. Alembic migrations bring the database schema to the current head during startup or explicit migration runs.

### Permissions Model

| Role | Incident capabilities |
| --- | --- |
| Any authenticated user | Read incidents, read details, add comments, read activity |
| Reporter | Full detail editing, workflow updates, deletion |
| Assigned engineer | Status, investigation notes, resolution notes, assignment |
| Superuser | Full access to all incidents and user administration |

Backend authorization lives in `backend/app/core/permissions.py`; the frontend uses permission flags returned by the API to decide which controls to show.

---

## 5. Project Folder Structure

```text
signaldesk-source/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── main.py              # API router composition
│   │   │   └── routes/
│   │   │       ├── incidents.py     # Incident CRUD, comments, activity
│   │   │       ├── issues.py        # Legacy issue API
│   │   │       ├── login.py         # Token login and password recovery
│   │   │       ├── users.py         # Users, signup, admin operations
│   │   │       └── utils.py         # Health check and test email
│   │   ├── core/
│   │   │   ├── config.py            # Environment-backed settings
│   │   │   ├── db.py                # Engine and session setup
│   │   │   ├── permissions.py       # Issue and incident access rules
│   │   │   └── security.py          # Password hashing and JWT
│   │   ├── alembic/                 # Migration environment and versions
│   │   ├── models.py                # SQLModel tables and API schemas
│   │   ├── crud.py                  # Shared persistence helpers
│   │   └── main.py                  # FastAPI application
│   ├── tests/                       # Pytest suite
│   ├── scripts/                     # Backend helper scripts
│   ├── Dockerfile
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── client/                  # Generated OpenAPI client
│   │   ├── components/              # Shared and incident UI components
│   │   ├── hooks/                   # Auth and app hooks
│   │   ├── lib/                     # Account/session helpers
│   │   ├── routes/
│   │   │   ├── _layout/
│   │   │   │   ├── dashboard.tsx
│   │   │   │   ├── calendar.tsx
│   │   │   │   ├── admin.tsx
│   │   │   │   └── incidents/
│   │   │   │       ├── index.tsx
│   │   │   │       └── $incidentId.tsx
│   │   │   ├── login.tsx
│   │   │   ├── signup.tsx
│   │   │   └── ...
│   │   ├── main.tsx
│   │   └── routeTree.gen.ts
│   ├── tests/                       # Playwright tests
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── docs/                            # Design notes, report, screenshots
├── scripts/                         # Repo-wide helpers and CI scripts
├── compose.yml                      # Base Compose services
├── compose.override.yml             # Local development overrides
├── compose.traefik.yml              # Traefik-oriented deployment variant
├── .env.example                     # Environment variable template
├── SIGNALDESK_PROGRESS.md           # Work log and verification record
├── deployment.md                    # Longer deployment notes
├── development.md                   # Longer development notes
└── README.md
```

---

## 6. Prerequisites

For the Docker-based workflow:

- Git
- Docker Desktop or Docker Engine with the Compose plugin
- At least 4 GB of free memory for the full stack
- Free local ports: `5173`, `8000`, `5432`, `8080`, `8090`, `1025`, `1080`
- A web browser

For running services outside Docker:

- Python 3.14 and [uv](https://docs.astral.sh/uv/)
- Node.js 22+ with npm (Bun is optional)
- A reachable PostgreSQL 18 instance

> The repository pins `requires-python = ">=3.14,<4.0"` for the backend. Use `uv`, which reads `.python-version` and installs the requested interpreter when available.

---

## 7. Installation

### Clone the repository

```bash
git clone https://github.com/Aadhi-vamshi/signaldesk.git
cd signaldesk
```

### Create the environment file

Linux/macOS:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set at least:

- `SECRET_KEY` — a long random value.
- `FIRST_SUPERUSER` — the bootstrap administrator email.
- `FIRST_SUPERUSER_PASSWORD` — the bootstrap administrator password.
- `POSTGRES_PASSWORD` — the database password.
- `PROJECT_NAME` — use `SignalDesk` for consistent API branding.

Generate a secret without committing it:

```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Never commit `.env`, passwords, tokens, or private keys.

### Install backend dependencies (optional outside Docker)

```bash
cd backend
uv sync
cd ..
```

### Install frontend dependencies (optional outside Docker)

```bash
cd frontend
npm install
cd ..
```

---

## 8. Local Docker Startup

The supported local environment is the Compose stack defined by `compose.yml` plus `compose.override.yml`.

From the repository root:

```bash
docker compose watch
```

`docker compose watch` builds the backend and frontend images, starts PostgreSQL, runs the prestart migration/bootstrap service, and watches backend/frontend source directories for changes.

If you do not need file watching:

```bash
docker compose up -d --build
```

Check status:

```bash
docker compose ps
```

The existing development checkout may use the Compose project name `signaldesk-source` because that is the directory name. Inspect the actual stack before acting:

```bash
docker compose ls
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

> Only run one SignalDesk Compose stack at a time. A second stack will conflict on `8000`, `5173`, and `5432`. Stop the duplicate stack without deleting volumes (`docker compose -p <project> stop`), or simply keep using the healthy existing stack. Never use `docker compose down -v` against a database you want to keep.

### Local services

| Service | URL / Port | Purpose |
| --- | --- | --- |
| Frontend | <http://localhost:5173> | React application |
| Backend API | <http://localhost:8000> | FastAPI |
| Swagger UI | <http://localhost:8000/docs> | Interactive API docs |
| ReDoc | <http://localhost:8000/redoc> | Alternative API docs |
| Health check | <http://localhost:8000/api/v1/utils/health-check/> | Backend health |
| Adminer | <http://localhost:8081> | Database administration |
| Traefik dashboard | <http://localhost:8090> | Local routing dashboard |
| MailCatcher | <http://localhost:1080> | Captured development email |
| PostgreSQL | `localhost:5432` | Database |

The first superuser is created by the backend prestart/bootstrap process from `FIRST_SUPERUSER` and `FIRST_SUPERUSER_PASSWORD`, but only when that user does not already exist.

### Stop the stack without deleting data

```bash
docker compose stop
```

To remove containers and networks while keeping named volumes:

```bash
docker compose down
```

Do **not** add `-v` unless you intentionally want to delete the database volume.

---

## 9. Database Configuration and Persistence

### Connection settings

The backend builds its SQLAlchemy URL from:

- `POSTGRES_SERVER`
- `POSTGRES_PORT`
- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`

Inside Docker Compose the backend uses `POSTGRES_SERVER=db` and port `5432`. For host-run backend development, use `POSTGRES_SERVER=localhost` and the published host port.

### Persistence

`compose.yml` declares the named volume `app-db-data` and mounts it at `/var/lib/postgresql/data/pgdata`. PostgreSQL data survives:

- container restarts,
- `docker compose stop`,
- `docker compose down`,
- image rebuilds.

It does **not** survive `docker compose down -v`, `docker volume rm`, or manual volume deletion.

The existing local checkout's volume is named with its Compose project prefix, for example `signaldesk-source_app-db-data`. Preserve it. Do not delete or recreate database volumes to fix application bugs.

### Migrations

Alembic migrations live in `backend/app/alembic/versions/`. Run them explicitly when developing outside Docker:

```bash
cd backend
uv run alembic upgrade head
uv run alembic current
```

Inside Docker, the `prestart` service runs:

```bash
python app/backend_pre_start.py
alembic upgrade head
python app/initial_data.py
```

The migration chain includes the incident tables and the incident `due_date` column.

### Backup and restore

Create a logical backup without exposing credentials:

```bash
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > signaldesk-backup.sql
```

Restore into an empty database:

```bash
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"' < signaldesk-backup.sql
```

Store backups securely; they contain application data.

---

## 10. Environment Variables

Values below are placeholders. Use the real values only in your local `.env` or deployment secret store, never in Git.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DOMAIN` | Production | Base domain used by Traefik routing/TLS. Use `localhost` locally. |
| `FRONTEND_HOST` | Yes | Public frontend origin used in emails and CORS. Local: `http://localhost:5173`. |
| `ENVIRONMENT` | Yes | `local`, `staging`, or `production`. Enables local-only routes and controls Sentry. |
| `PROJECT_NAME` | Yes | FastAPI/application title. Use `SignalDesk`. |
| `STACK_NAME` | Yes | Compose/Traefik stack prefix. |
| `BACKEND_CORS_ORIGINS` | Yes | Comma-separated allowed frontend origins. |
| `SECRET_KEY` | Yes | JWT signing secret. Use a long random value. |
| `FIRST_SUPERUSER` | Yes | Bootstrap administrator email. |
| `FIRST_SUPERUSER_PASSWORD` | Yes | Bootstrap administrator password. |
| `POSTGRES_SERVER` | Yes | Database host. `db` in Compose, `localhost` for host development. |
| `POSTGRES_PORT` | Yes | Database port. `5432` in Compose. |
| `POSTGRES_DB` | Yes | Database name. |
| `POSTGRES_USER` | Yes | Database user. |
| `POSTGRES_PASSWORD` | Yes | Database password. |
| `SMTP_HOST` | Optional | SMTP host for password recovery and notifications. |
| `SMTP_USER` | Optional | SMTP username. |
| `SMTP_PASSWORD` | Optional | SMTP password. |
| `SMTP_PORT` | Optional | SMTP port, default `587`. |
| `SMTP_TLS` | Optional | Enable STARTTLS. |
| `SMTP_SSL` | Optional | Enable implicit TLS. |
| `EMAILS_FROM_EMAIL` | Optional | Sender address for outbound email. |
| `SENTRY_DSN` | Optional | Sentry DSN; active outside local environment. |
| `DOCKER_IMAGE_BACKEND` | Compose | Backend image name. |
| `DOCKER_IMAGE_FRONTEND` | Compose | Frontend image name. |
| `VITE_API_URL` | Frontend build | Backend base URL baked into the production frontend build. Local Compose override uses `http://localhost:8000`. |

### Frontend environment

Vite reads `VITE_API_URL` at build time. It is set as a Docker build argument in `compose.override.yml` for local development and in `compose.yml` for production-style builds.

For a local non-Docker frontend:

PowerShell:

```powershell
$env:VITE_API_URL = "http://localhost:8000"
npm run dev
```

Linux/macOS:

```bash
VITE_API_URL=http://localhost:8000 npm run dev
```

---

## 11. Backend and Frontend Instructions

### Backend outside Docker

Prerequisites: PostgreSQL running and `.env` pointing at it.

```bash
cd backend
uv sync
uv run alembic upgrade head
uv run fastapi dev app/main.py
```

The API is served at `http://localhost:8000`.

Useful commands:

```bash
uv run pytest tests/api/routes/test_incidents.py -q
uv run ruff check app tests
uv run mypy app
```

### Frontend outside Docker

```bash
cd frontend
npm install
npm run dev
```

The development server is served at `http://localhost:5173` by default.

Regenerate the API client after backend schema changes:

```bash
cd frontend
npm run generate-client
```

This uses `openapi-ts.config.ts` and the backend OpenAPI schema.

### Frontend production build

```bash
cd frontend
npm run build
```

The build performs a TypeScript check and writes static assets to `frontend/dist/`.

To preview the built app locally:

```bash
npm run preview
```

Make sure `VITE_API_URL` points at a running backend before building.

---

## 12. API Endpoints

All endpoints are prefixed with `/api/v1` unless noted. Interactive documentation is available at `/docs` and `/redoc`.

### Authentication and users

| Method | Path | Purpose | Access |
| --- | --- | --- | --- |
| `POST` | `/login/access-token` | OAuth2 password login; returns a JWT access token | Public |
| `POST` | `/login/test-token` | Validate a token and return the current user | Authenticated |
| `POST` | `/users/signup` | Register a new account | Public |
| `GET` | `/users/me` | Read the current user | Authenticated |
| `PATCH` | `/users/me` | Update the current user's profile | Authenticated |
| `PATCH` | `/users/me/password` | Change the current password | Authenticated |
| `DELETE` | `/users/me` | Delete the current account (superusers cannot self-delete) | Authenticated |
| `GET` | `/users/` | List users | Superuser |
| `POST` | `/users/` | Create a user | Superuser |
| `GET` | `/users/lookup?email=` | Look up a user by email | Authenticated |
| `GET` | `/users/{user_id}` | Read a user | Self or superuser |
| `PATCH` | `/users/{user_id}` | Update a user | Superuser |
| `DELETE` | `/users/{user_id}` | Delete a user | Superuser |
| `POST` | `/password-recovery/{email}` | Start password recovery | Public |
| `POST` | `/reset-password/` | Reset a password with a token | Public |
| `GET` | `/utils/health-check/` | Health check | Public |
| `POST` | `/utils/test-email/` | Send a test email | Superuser |

### Incidents

| Method | Path | Purpose | Access |
| --- | --- | --- | --- |
| `GET` | `/incidents/` | List incidents; supports `skip`, `limit`, `status`, `severity`, `assignee_id`, `q` | Authenticated |
| `POST` | `/incidents/` | Create an incident; starts as `Open` | Authenticated |
| `GET` | `/incidents/{id}` | Read incident details plus permission flags | Authenticated |
| `PUT` | `/incidents/{id}` | Update details and/or workflow fields | Reporter, superuser, or assignee as allowed |
| `DELETE` | `/incidents/{id}` | Delete an incident and its children | Reporter or superuser |
| `POST` | `/incidents/{id}/reopen` | Reopen a resolved or closed incident | Reporter, superuser, or assignee |
| `GET` | `/incidents/{id}/comments` | List comments | Authenticated |
| `POST` | `/incidents/{id}/comments` | Add a comment | Authenticated |
| `GET` | `/incidents/{id}/activity` | List activity history, newest first | Authenticated |

### Legacy issue API

These routes remain for migration compatibility. The active dashboard and calendar use incident data, not these endpoints.

| Method | Path |
| --- | --- |
| `GET`, `POST` | `/issues/` |
| `GET`, `PUT`, `DELETE` | `/issues/{id}` |
| `GET`, `POST` | `/issues/{id}/comments` |
| `GET`, `POST` | `/issues/{id}/shares` |
| `DELETE` | `/issues/{id}/shares/{user_id}` |
| `GET` | `/issues/calendar` |

### Example: authenticate and create an incident

Use form encoding for the token endpoint:

```bash
curl -X POST "http://localhost:8000/api/v1/login/access-token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "username=admin@example.com" \
  --data-urlencode "password=your-password"
```

Then use the returned token:

```bash
curl -X POST "http://localhost:8000/api/v1/incidents/" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Payment API latency",
    "description": "Checkout requests are timing out",
    "severity": "High",
    "affected_services": "payments, checkout",
    "due_date": "2027-01-15"
  }'
```

Never put real credentials in shell history or committed files.

---

## 13. Authentication

SignalDesk uses the OAuth2 password flow:

1. `POST /api/v1/login/access-token` with form fields `username` and `password`.
2. The backend verifies the password hash and returns `access_token`.
3. The frontend sends `Authorization: Bearer <token>` on API requests.
4. Tokens are validated and resolved to a user for every protected request.
5. Invalid or expired tokens result in `401`; the frontend clears the active session and redirects to login.

Notes:

- Passwords are hashed with `pwdlib` (Argon2/bcrypt support).
- JWT lifetime is controlled by `ACCESS_TOKEN_EXPIRE_MINUTES` in `backend/app/core/config.py` (default: 8 days).
- The first superuser is bootstrapped from environment variables.
- New users can self-register; administrators can also create users.
- Inactive users cannot authenticate.
- The frontend supports multiple saved accounts, but the API remains stateless and validates the active bearer token on every request.

### Bootstrap administrator

Set these before the first backend start:

```dotenv
FIRST_SUPERUSER=admin@example.com
FIRST_SUPERUSER_PASSWORD=use-a-strong-password
```

If the configured user already exists, the bootstrap step does not overwrite the existing password.

---

## 14. Incident Management Workflow

### Status lifecycle

| Status | Meaning |
| --- | --- |
| `Open` | Reported and not yet actively investigated. |
| `Investigating` | An engineer is actively working the incident. |
| `Resolved` | A fix or mitigation has been applied. `resolved_at` is recorded. |
| `Closed` | The incident is complete and should no longer appear as active. `resolved_at` is preserved. |

Changing a resolved/closed incident back to an active status clears `resolved_at`. The dedicated reopen endpoint returns the incident to `Open`.

### Severity

| Severity | Intended use |
| --- | --- |
| `Critical` | Major customer or production impact. |
| `High` | Significant degradation or narrow outage. |
| `Medium` | Limited impact with a workaround. |
| `Low` | Minor issue or follow-up work. |

### Standard flow

1. A user creates an incident. Status is always `Open`.
2. The reporter or a superuser sets severity, affected services, assignee, due date, and details.
3. The assigned engineer moves the incident to `Investigating` and records investigation notes.
4. The engineer or reporter records resolution notes and moves the incident to `Resolved`.
5. The reporter or superuser closes it when follow-up is complete.
6. If the problem returns, the incident is reopened and `resolved_at` is cleared.
7. Comments capture discussion; activity history captures state changes.

### Permissions in practice

- Any authenticated user can read incidents and comment.
- Only the reporter or a superuser can edit core details or delete.
- The assigned engineer can update status, notes, and assignment without being able to rename the incident.
- The API returns `is_owner`, `can_edit`, `can_update_status`, and `can_delete` flags so the UI can render the correct controls.

### Due dates and delivery

`due_date` is optional. It is shown on the incident detail page and drives the calendar. It does not replace status or severity; it is a delivery/deadline signal.

---

## 15. Dashboard and Calendar

### Dashboard (`/dashboard`)

The dashboard is the authenticated landing page. It uses the incident list API and preserves the approved SignalDesk visual design.

It shows:

- **Open**, **Investigating**, **Resolved**, and **Closed** counts.
- **Active incidents**, filtered to Open/Investigating and sorted by severity.
- **Recently updated**, sorted by `updated_at` then `created_at`.
- A critical active incident count.
- **Incident overview**: total, active, and resolved-or-closed counts.
- A button/link to the full incident list.
- An incident-specific empty state when there are no records.

### Calendar (`/calendar`)

The calendar displays incidents by `due_date` in a month grid.

- Previous/next month and Today navigation.
- Incident chips colored by severity.
- Up to three incidents per day, with a `+N more` indicator.
- Each chip links to the incident detail page.
- Incidents without a due date are not placed on the calendar.
- The page shows loading, error, and empty-day states.

The active calendar is incident-based. The old issue calendar route/API remains only as legacy code.

---

## 16. Admin Functionality

Administration is available to superusers at `/admin` and through the user API.

Capabilities:

- List all users with role and active status.
- Create a user.
- Update a user's profile, email, active state, password, or superuser flag.
- Delete a user.

Safety rules:

- Only superusers can access the user list and user-management mutations.
- Superusers cannot delete their own account.
- A user referenced by an incident as reporter, comment author, or activity actor cannot be deleted; the API returns `409` to preserve incident history.
- Assigned users can be removed from incidents without deleting the user.
- The Admin sidebar item is hidden for non-superusers, and backend checks remain authoritative.

Authentication pages:

- `/login` — sign in.
- `/signup` — register.
- `/recover-password` — request a reset.
- `/reset-password` — complete a reset with a token.

---

## 17. Testing

### Backend incident tests (recommended targeted check)

Run against an **isolated test database**, never the real development volume.

Create a throwaway PostgreSQL container:

```bash
docker run --rm -d \
  --name signaldesk-test-db \
  -e POSTGRES_USER=signaldesk \
  -e POSTGRES_PASSWORD="$TEST_DB_PASSWORD" \
  -e POSTGRES_DB=app_test \
  -p 5433:5432 \
  postgres:18
```

Point the backend at it and apply migrations:

```bash
cd backend
POSTGRES_SERVER=localhost \
POSTGRES_PORT=5433 \
POSTGRES_DB=app_test \
POSTGRES_USER=signaldesk \
POSTGRES_PASSWORD="$TEST_DB_PASSWORD" \
uv run alembic upgrade head
```

Run the incident suite:

```bash
POSTGRES_SERVER=localhost \
POSTGRES_PORT=5433 \
POSTGRES_DB=app_test \
POSTGRES_USER=signaldesk \
POSTGRES_PASSWORD="$TEST_DB_PASSWORD" \
uv run pytest tests/api/routes/test_incidents.py -q
```

The test fixtures delete all users, issues, comments, incidents, and activity at teardown. They are guarded to refuse the local `localhost:5432` development database unless explicitly overridden. Keep that guard in place.

### Full backend suite

Only run this against a disposable database:

```bash
cd backend
uv run pytest
```

### Frontend production build

```bash
cd frontend
npm install
npm run build
```

This is the required frontend typecheck and production build.

### Docker configuration validation

```bash
docker compose -p signaldesk-source -f compose.yml -f compose.override.yml config --quiet
```

A successful run prints no configuration errors.

### Playwright (optional)

The repository includes a Playwright suite under `frontend/tests/`. The package script uses `bunx`; if Bun is not installed, use:

```bash
cd frontend
npx playwright test
```

The Playwright suite covers the current Incident-based application, including authentication and incident workflows. The latest reported verification passed all 69 tests locally with --fail-on-flaky-tests. GitHub Actions verification: https://github.com/Aadhi-vamshi/signaldesk/actions/runs/46630984508.

### Destructive test script warning

`scripts/test.sh` runs `docker compose down -v --remove-orphans`. It **deletes database volumes**. Never run it against a stack whose data you need. The README commands above are the safe local testing path.

---

## 18. Production Build Instructions

### Backend

```bash
docker build -f backend/Dockerfile -t signaldesk-backend .
```

The backend image runs the prestart migration/bootstrap command before serving traffic through the Compose configuration.

### Frontend

```bash
cd frontend
VITE_API_URL=https://api.example.com npm run build
```

The output is written to `frontend/dist/`.

### Compose production-style build

Create a production `.env` with real secrets and URLs, then:

```bash
docker compose -f compose.yml build
docker compose -f compose.yml up -d
```

`compose.override.yml` is for local development (published host ports, reload, MailCatcher). For a production-style run, use `-f compose.yml` explicitly or remove the override from the deployment process.

Before exposing a deployment:

- Set `ENVIRONMENT=production`.
- Set `SECRET_KEY` to a strong random value.
- Set `FIRST_SUPERUSER_PASSWORD` to a strong value.
- Set `FRONTEND_HOST` and `BACKEND_CORS_ORIGINS` to the real frontend origin.
- Configure SMTP if password recovery is required.
- Put TLS in front of the app (Traefik configuration is provided).
- Do not expose Adminer or MailCatcher publicly.

---

## 19. Railway Deployment Architecture

The existing Railway production deployment follows the same separated architecture as the Docker stack:

```text
Browser
  │
  ├── Frontend service (Nginx + built React SPA)
  │       │  VITE_API_URL
  │       ▼
  └── Backend service (FastAPI /api/v1)
          │
          ▼
      Managed PostgreSQL
```

### Backend service

- Built from `backend/Dockerfile`.
- Runs Alembic migrations and initial data bootstrap during startup.
- Requires `SECRET_KEY`, `FIRST_SUPERUSER`, `FIRST_SUPERUSER_PASSWORD`, `POSTGRES_*`, `FRONTEND_HOST`, `BACKEND_CORS_ORIGINS`, and `ENVIRONMENT=production`.
- Exposes the API and `/docs`.

### Frontend service

- Built from `frontend/Dockerfile`.
- Uses an Nginx stage to serve static assets.
- Requires `VITE_API_URL` at build time, pointing at the Railway backend URL.
- Uses the included SPA fallback in `frontend/nginx.conf`.

### Database

- Managed PostgreSQL add-on or service.
- `POSTGRES_SERVER`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` come from the Railway database credentials.
- Do not commit Railway credentials or production URLs to this repository.

### Deployment notes

- Do not change working Railway production settings without approval.
- Do not push or deploy from a local verification session unless explicitly authorized.
- Any schema change must ship with an Alembic migration; the backend prestart process applies it.
- Keep the frontend `VITE_API_URL` aligned with the deployed backend URL after rebuilding.

---

## 20. Security Considerations

- **Secrets**: `.env` is git-ignored. Never commit `SECRET_KEY`, database passwords, SMTP credentials, Sentry DSNs, or Railway tokens.
- **Password storage**: passwords are hashed with pwdlib; plaintext passwords are never stored.
- **JWT**: tokens are signed with `SECRET_KEY`; use a long random value and rotate it if leaked.
- **Authorization**: permissions are enforced in backend route/service code, not only by hiding UI controls.
- **Audit history**: incident activity and comments are preserved. User deletion is blocked when it would orphan incident history.
- **Input validation**: SQLModel/Pydantic enforce lengths, enum values, and required fields. ORM queries are parameterized.
- **CORS**: restrict `BACKEND_CORS_ORIGINS` to known frontend origins.
- **TLS**: terminate HTTPS at the proxy/load balancer. The provided Traefik configuration includes HTTPS routing and redirects.
- **Database exposure**: do not publish PostgreSQL, Adminer, or MailCatcher ports publicly in production.
- **Test isolation**: never point pytest at the real development database; the fixtures are destructive at teardown.
- **Dependencies**: review and update dependencies regularly; keep container base images current.
- **Backups**: back up the database before upgrades and store backups securely.

---

## 21. Screenshots

Actual screenshots captured from the running local application:

### Dashboard

![SignalDesk incident dashboard](docs/images/demo/dashboard-incidents.png)

### Incident list

![SignalDesk incident list with search and filters](docs/images/demo/incidents-list.png)

### Calendar

![SignalDesk calendar showing an incident by due date](docs/images/demo/incidents-calendar.png)

Older screenshots from the legacy issue workflow remain in `docs/images/demo/` for historical reference.

---

## 22. Troubleshooting

### Port already in use (`8000`, `5173`, `5432`)

Another Compose stack or local process is using the port.

```bash
docker compose ls
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

Stop the duplicate stack without deleting volumes:

```bash
docker compose -p <duplicate-project-name> stop
```

Do not run `docker compose down -v`.

### Backend container is unhealthy

```bash
docker compose logs --tail=200 backend
docker compose logs --tail=200 prestart
```

Check:

- PostgreSQL is healthy.
- `POSTGRES_*` values match the initialized database.
- Alembic migrations reached head.
- `SECRET_KEY` is set.
- Port `8000` is free.

### Database authentication failed

The password in `.env` must match the password used when the PostgreSQL volume was initialized. If the volume predates a password change, update the role password with an authorized database session; do not delete the volume to “fix” authentication.

### Frontend shows network errors or calls the wrong API

The frontend bakes `VITE_API_URL` into the build. Rebuild after changing it:

```bash
cd frontend
VITE_API_URL=http://localhost:8000 npm run build
```

For Docker, rebuild the frontend image:

```bash
docker compose build frontend
docker compose up -d frontend
```

### 401 Unauthorized

- Sign in again.
- Clear stale saved accounts/session data in the browser.
- Confirm the backend is using the same `SECRET_KEY` that signed the token.
- Check that the user is active.

### Migrations are out of date

```bash
cd backend
uv run alembic current
uv run alembic upgrade head
```

Inside Docker:

```bash
docker compose exec backend alembic current
docker compose exec backend alembic upgrade head
```

### Calendar is empty

The calendar only displays incidents with a `due_date`. Edit an incident and set a due date, then return to the calendar. Check that you are viewing the correct month.

### Tests refuse to run

The test guard blocks `localhost:5432` to protect development data. Use the isolated test database on port `5433` as shown in the Testing section.

### Reset the local development stack without losing data

```bash
docker compose down
docker compose up -d --build
```

Use `docker compose down -v` only when you intentionally want a completely new database.

---

## 23. Future Improvements

These are backlog ideas, not current features:

- Email and in-app notifications for assignment and status changes.
- SLA timers and escalation policies.
- Attachments and runbook links.
- Labels, saved filters, and pagination for large incident volumes.
- Real-time updates through WebSockets or server-sent events.
- Incident timeline export and post-incident review reports.
- Service catalog and dependency mapping.
- SSO/OIDC integration.
- More comprehensive Playwright coverage for incident workflows.
- Accessibility and responsive-layout audits.

---

## 24. License

SignalDesk is licensed under the [MIT License](LICENSE).

Third-party attribution and license information is available in:

- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- the `licenses/` directory

---

## 25. Quick Reference

```bash
# Start local stack
docker compose watch

# Check services
docker compose ps

# Backend logs
docker compose logs -f backend

# Apply migrations
cd backend && uv run alembic upgrade head

# Incident tests (isolated DB on port 5433)
cd backend && uv run pytest tests/api/routes/test_incidents.py -q

# Frontend build
cd frontend && npm run build

# Frontend dev server
cd frontend && npm run dev

# Docker configuration check
docker compose -p signaldesk-source -f compose.yml -f compose.override.yml config --quiet
```

For deeper deployment and development notes, see [deployment.md](deployment.md) and [development.md](development.md). For the verification log, see [SIGNALDESK_PROGRESS.md](SIGNALDESK_PROGRESS.md).
