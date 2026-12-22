# Volunteer Hub - Backend

The Volunteer Hub backend is planned as the API and data layer for the Volunteer Hub web application. It will connect the JavaScript frontend to a MySQL database and support volunteers, NGOs/organizations, and administrators.

> **Project status:** This folder currently contains project documentation only. The API, database schema, authentication, and setup commands described below are planned work and are not implemented yet.

## Project Information

- **Project:** Volunteer Hub
- **Team:** G3
- **Team leader:** BOREY MOEUN
- **Backend developer:** SA EM SROMEM
- **Frontend developer:** Tata Tha
- **Follow-up teacher:** MENGHEANG PHO
- **WEP Generation:** 2027C

## Purpose

The project proposal describes a platform where volunteers can find and apply for opportunities, organizations can publish activities and manage applications, and administrators can review organization verification requests and manage platform content.

The proposal's survey included 22 respondents. Its findings are useful for defining this student project's needs, but should not be treated as representative of all volunteers or organizations.

## Planned Technology

- **Runtime:** Node.js
- **Web framework:** Express.js
- **Database:** PostgrSQL
- **API style:** REST over JSON
- **Version control and CI:** GitHub and GitHub Actions

## Planned Architecture

```text
Volunteer / NGO / Administrator
              |
              v
       JavaScript Frontend
              |
        HTTP JSON requests
              |
              v
      Node.js + Express API
              |
              v
          PostgrSQL Database
```

The frontend should communicate with the backend through API requests. The backend must validate requests, enforce authentication and permissions, apply application rules, and return consistent JSON responses. The database must only be accessed by the backend, never directly by browser code.

## Planned Backend Responsibilities

### Authentication and accounts

- Register and authenticate users.
- Store passwords as secure hashes; never store or return plaintext passwords.
- Support the roles `volunteer`, `ngo`, and `admin`.
- Protect authenticated routes and enforce permissions on the server.
- Provide a safe logout/session or token strategy selected during implementation.

### Activities and applications

- Return published activities and support search/filter criteria.
- Allow eligible organizations to create and manage their own activities.
- Allow authenticated volunteers to apply for activities.
- Prevent duplicate applications and reject applications to closed or full activities.
- Let an organization manage applications only for its own activities.
- Support application statuses such as `Pending`, `Approved`, `Rejected`, and `Cancelled`.

### Organization profiles and verification

- Store organization background, contact, and verification-submission information.
- Allow administrators to review and approve or reject verification requests.
- Show an organization as verified only after an authorized administrator approves it.
- Allow organizations to manage their own profiles and activities, subject to verification rules.

### Administration

- Restrict administrative operations to authorized administrator accounts.
- Support user and platform-content management.
- Record organization verification decisions and relevant review information.

## Proposed Data Model

The final schema should be designed and reviewed before implementation. The proposal identifies these core entities:

| Entity | Purpose |
|---|---|
| `users` | Account identity, credentials, role, and account status |
| `organizations` | Organization profile, background, contact details, and verification status |
| `activities` | Organization-owned opportunities, descriptions, dates, locations, requirements, capacity, and publication status |
| `registrations` | Volunteer applications and their status for activities |
| `announcements` | Organization messages associated with an organization or activity |
| `notifications` | User-facing messages and read status, if included in the MVP |

Use primary and foreign keys, appropriate uniqueness constraints, and indexes for common lookups. Define ownership and deletion behavior carefully, especially for users, organizations, activities, and registrations.

## API Scope

The exact routes and response formats should be agreed with the frontend developer before integration. The planned API should cover:

- Authentication and account management
- Public activity listing, filtering, and activity details
- Volunteer applications and a volunteer's application history
- Organization profiles and activity management
- Organization application review and status updates
- Administrator user/content management and organization verification

All protected operations must check the authenticated user's role and resource ownership on the server. Hiding a button in the frontend is not authorization.

## Planned User Flows

### Volunteer

1. Register and log in.
2. Browse and filter published activities.
3. Review activity and organization information.
4. Apply to an available activity.
5. View the application status and registration history.

### NGO / Organization

1. Create an organization account and provide profile/background information.
2. Submit organization information for administrator review.
3. After approval, publish and manage activities.
4. Review applications for its own activities and update their statuses.
5. Share activity announcements or updates where supported.

### Administrator

1. Log in using an authorized administrator account.
2. Review submitted organization information.
3. Approve or reject verification requests and record the decision.
4. Manage users and platform content using authorized administrative operations.

## Development Setup

There is no runnable backend in this folder yet, so installation and start commands are not available. When implementation begins:

1. Confirm the Node.js version and MySQL environment the team will use.
2. Create the backend package and install the agreed dependencies.
3. Design and review the schema, constraints, and seed data.
4. Configure database access and environment variables.
5. Implement and test authentication and authorization before protected features.
6. Add activity, registration, organization, and administrator APIs in agreed stages.
7. Connect the frontend and backend locally, then test the complete workflows.

Never commit database passwords, signing keys, or other secrets. Use a local environment file that is excluded from version control, and provide a safe example file containing placeholder values only once the application defines its required configuration.

## Security and Privacy Requirements

- Hash passwords with an established password-hashing library.
- Validate and normalize all incoming data on the server.
- Use parameterized database queries or a reputable data-access library.
- Enforce authentication, role permissions, and ownership checks on every protected operation.
- Do not expose volunteer personal information to unauthorized users or organizations.
- Keep secrets out of source control and return generic errors that do not disclose credentials or internal implementation details.
- Use HTTPS in deployed environments and configure browser access (CORS) only for the required frontend origins.
- Collect only information needed to provide the service.

## Testing and Quality Checks

The backend test plan should cover:

- Valid and invalid registration/login requests.
- Passwords are never stored as plaintext.
- Unauthenticated users cannot access protected operations.
- Users cannot perform actions outside their roles or ownership.
- Volunteers cannot submit duplicate applications or apply to closed/full activities.
- Organizations can only manage their own activities and applications.
- Only administrators can approve or reject organization verification.
- Invalid input and database failures return clear, consistent error responses.

When code is added, configure the project's scripts and GitHub Actions to run the available tests and lint/syntax checks on pushes and pull requests.

## Team Responsibilities

| Member | Focus |
|---|---|
| BOREY MOEUN | Team coordination, repository workflow, CI/deployment support, and frontend/backend integration |
| SA EM SROMEM | PostgrSQL design, backend APIs, authentication, validation, application logic, and NGO/admin permissions |
| Tata Tha | Frontend pages and forms, responsive UI, and API integration |

These are focus areas rather than strict boundaries. The team should review each other's work, test complete user flows, and document API and database decisions.

## Related Project

The frontend prototype and its current limitations are documented in the [Volunteer Hub frontend README](../Volunteer%20Hub%20%E2%80%93%20Frontend/volunteer-hub/README.md). Update this link if the projects are moved into a shared repository.
