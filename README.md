# Smart Roster Management System

A production-quality MERN stack workforce scheduling and resource allocation management system designed for operations managers managing employees across multiple brands, processes, and operational pods.

## Current Status
- **Phase 0**: Requirement analysis & system architecture completed.
- **Phase 1**: Project initialization, environment setup, Express API skeleton (`/api/health`), Vite + React + Tailwind client shell, and Vitest/Supertest test harness completed.
- **Phase 2**: MongoDB connection manager, UTC date/shift utilities, Zod validation & centralized error middlewares, and all 12 Mongoose schemas (`User`, `Employee`, `Pod`, `Brand`, `Process`, `Assignment`, `WorkingRule`, `Leave`, `Holiday`, `Roster`, `Conflict`, `RosterAuditLog`) completed and unit-tested.
- **Phase 3**: JWT authentication, `bcrypt` password hashing, `authenticate` & `authorize` RBAC middlewares, `/api/auth/*` endpoints, initial Admin seed script (`seedAdmin.js`), and Supertest auth/RBAC tests completed.
- **Phase 4**: Frontend foundation (`AuthContext`, `ToastContext`, Axios JWT interceptors, `ProtectedRoute`, reusable UI primitives, dark navy sidebar `MainLayout` with all 13 navigation routes, `LoginPage`, `SettingsPage`, live `DashboardPage` with Recharts) and `/api/dashboard/overview` backend endpoint completed.
- **Phase 5**: Full CRUD, search/filtering, RBAC pod-scoping, bidirectional Pod–Employee sync, and detail views for **Employees**, **Brands**, **Processes**, and **Pods** (backend APIs + React pages).
- **Phase 6**: Ternary **Resource Allocation / Assignments** (`Employee × Brand × Process`) with active-reference checks, overlapping date-range duplicate prevention, RBAC scoping (Admin/Pod Lead/Employee), and React `AssignmentsPage`.
- **Phase 7**: **Working Rules**, **Leave & Comp-Off Workflow**, and **Public Holidays** management—including per-weekday staffing overrides, overlapping rule guards, post-approval roster impact detection, and React UIs (`WorkingRulesPage`, `LeavesHolidaysPage`).
- **Phase 8**: Modular **Automatic Roster Generation Engine** (`services/roster/`: `availabilityChecker`, `coverageChecker`, `constraintValidator`, `rosterScoring`, `conflictDetector`, `rosterGenerator`), `/api/rosters/generate` endpoints, realistic **30-employee / 10-brand / 5-pod / 4-process** seed (`seed.js`), and `GenerateRosterPage`.
- **Phase 9**: **Conflict Management & Publish Validation Gate** (`/api/conflicts`, `/api/rosters/:id/validate`, `/api/rosters/:id/publish`, `/api/rosters/:id/unpublish`, Admin-only override with mandatory reason, `ConflictsPage`).
- **Phase 10**: **Interactive Roster Calendar & Manual Editing** (Monthly/Weekly & Company/Pod/Brand/Process/Employee views, color-coded status grid + coverage-gap strip, targeted non-mutating `/entries/preview` validation impact + `/entries` save in `EntryEditModal` & `RosterCalendarPage`).
- **Phase 11**: **Change Management & Targeted Revalidation** (`GET /api/rosters/:id/revalidation-plan`, `POST /api/rosters/:id/revalidate-affected`, `GET /api/rosters/:id/audit-logs`, conflict-free backup ranking, preservation of unrelated entries, and `ChangeManagementPanel`).
- **Phase 12**: **Analytics, Reports & CSV Export** (`GET /api/reports/monthly`, `GET /api/reports/monthly/export` with employee working days, weekly-off/leave splits, brand staffing, process coverage, pod workload, and `ReportsPage`).
- **Phase 13**: **Comprehensive Testing & Hardening** (54 tests across 13 Vitest/Supertest suites covering all scheduling constraints, overnight shift overlaps, manual edit preservation, scoped holidays, and RBAC + Vite `manualChunks` bundle optimization + multi-shift add trigger on `RosterCalendarPage`).

## Project Structure
```text
smart-roster-management/
├── client/                  # React + Vite + Tailwind CSS frontend
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/        # Axios API client
│   │   └── utils/
│   └── .env.example
├── server/                  # Node.js + Express + Mongoose REST API
│   ├── src/
│   │   ├── config/          # Env validation (Zod)
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── seed/
│   │   ├── services/
│   │   │   └── roster/      # Scheduling & conflict engine
│   │   ├── utils/
│   │   ├── validators/
│   │   ├── app.js           # Express app (testable without listening)
│   │   └── server.js        # HTTP server & graceful shutdown
│   ├── tests/
│   └── .env.example
├── .env.example             # Combined environment variable reference
├── .gitignore
└── package.json             # Root workspace scripts
```

## Quick Local Setup (Phase 1)
1. Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`.
2. Install dependencies:
   - `npm --prefix server install`
   - `npm --prefix client install`
3. Run backend tests: `npm --prefix server test`
4. Run frontend production build check: `npm --prefix client run build`
5. Start backend (`npm run dev:server`) and frontend (`npm run dev:client`).
