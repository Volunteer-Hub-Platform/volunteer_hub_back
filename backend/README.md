# Volunteer Hub Backend

REST API for the Volunteer Hub frontend, built with Node.js, Express, and PostgreSQL.

## Requirements

- Node.js 20 or later
- PostgreSQL

## Setup

1. Create a PostgreSQL database named `volunteer_hub`.
2. Copy `.env.example` to `.env` and set your database password and a random session secret (at least 32 characters).
3. Set `FRONTEND_ORIGIN` to the exact origin serving the frontend. For VS Code Live Server this is often `http://127.0.0.1:5500`.
4. Install dependencies and create the database tables:

   ```sh
   npm install
   npm run db:migrate
   ```

5. Start the API:

   ```sh
   npm run dev
   ```

The API listens on `http://localhost:3000`. `GET /api/health` checks the database connection. Session storage is kept in PostgreSQL and the session cookie is HTTP-only.

## Create the first admin

Administrators cannot register through the public registration page. After running `npm run db:migrate`, create an admin from the backend folder in PowerShell:

```powershell
$env:ADMIN_EMAIL = Read-Host "Admin email"
$securePassword = Read-Host "Admin password" -AsSecureString
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
npm run admin:create
Remove-Item Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD
```

The password is hashed before it is stored. Use a unique email and a password of 8-72 characters. Sign in at `frontend/page/login.html`; successful admin login opens the admin dashboard. Account deactivation blocks future sign-ins but preserves related records, and the final active admin cannot be deactivated.

## API routes

| Method | Route | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/logout` | Public |
| GET | `/api/auth/me` | Signed in |
| GET | `/api/activities?q=&category=&location=&date=` | Public |
| GET | `/api/activities/:activityId` | Public |
| GET | `/api/organizations` | Public |
| GET | `/api/activities/ngo/mine` | NGO |
| POST | `/api/activities` | NGO |
| PATCH | `/api/activities/:activityId` | Owning NGO |
| DELETE | `/api/activities/:activityId` | Owning NGO (cancels the activity) |
| POST | `/api/activities/:activityId/applications` | Volunteer |
| GET | `/api/applications/me` | Volunteer |
| GET | `/api/ngo/applications` | NGO |
| PATCH | `/api/ngo/applications/:applicationId` | Owning NGO |
| GET/PATCH | `/api/profile` | Signed in |
| POST | `/api/contact` | Public |
| GET | `/api/admin/overview` | Admin |
| GET/PATCH | `/api/admin/users` and `/api/admin/users/:userId` | Admin |
| GET/PATCH | `/api/admin/organizations` and `/api/admin/organizations/:organizationId` | Admin |
| GET/PATCH | `/api/admin/activities` and `/api/admin/activities/:activityId` | Admin |
| GET/PATCH | `/api/admin/applications` and `/api/admin/applications/:applicationId` | Admin |
| GET/PATCH | `/api/admin/messages` and `/api/admin/messages/:messageId` | Admin |

JSON request bodies are validated on the server. Passwords are hashed; they are never returned by the API. Use `credentials: "include"` in frontend `fetch()` requests so the browser sends the session cookie. The frontend origin must match `FRONTEND_ORIGIN`.

No sample account or activity is created automatically. Register an NGO account, then use it to create activities.
