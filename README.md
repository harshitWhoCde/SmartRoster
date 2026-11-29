# Smart Roster Management System

A production-quality MERN stack workforce scheduling, resource allocation, conflict detection, and change-management platform built for operations teams managing employees across multiple brands, processes, and operational pods.

---

## 1. Project Overview

**Smart Roster Management System** automates monthly workforce roster generation while enforcing real operational constraints: employee availability, weekly offs, public holidays, approved leaves, comp-offs, brand/process-specific working calendars, per-weekday minimum staffing counts, and cross-brand shift overlap prevention.

Unlike a generic calendar app, it separates **Brand/Process operational demand** from **Employee availability**, detects and classifies every coverage gap or rule violation, enforces a strict publish validation gate, supports live-previewed manual edits, and handles mid-month leave approvals via targeted revalidation and audit trails.

---

## 2. Problem Statement

E-commerce and D2C operations teams manage complex staffing matrices:
- **~80% single-resource brands** where one dedicated specialist handles multiple processes (e.g., Customer Support, Abandoned Cart Conversion, Retention) and any absence causes immediate coverage risk.
- **~20% multi-resource brands** where specialists either handle isolated processes (no unqualified cross-substitution) or share a process for redundancy.
- **Cross-brand employees** working across multiple client accounts where overlapping shift windows must be prevented.
- **Heterogeneous calendars** where `Brand A + CS` runs 7 days/week while `Brand B + CS` runs Mon–Sat with 2 staff on weekdays, 1 on Saturday, and public holidays off.

Manually tracking these constraints in spreadsheets leads to silent double-booking, unstaffed client SLAs, and broken schedules whenever a leave is approved mid-month.

---

## 3. Core Features

- **Role-Based Access Control (Backend + Frontend)**: `ADMIN` (Operations Manager), `POD_LEAD` (team-scoped), and `EMPLOYEE` (self-scoped).
- **Live Operations Dashboard**: Real-time MongoDB aggregations for KPIs, Pod/Brand distribution charts, Working vs. Off splits, today's employee availability, pending leaves, and critical conflicts.
- **Master Data Management**: Full CRUD, search, filtering, and detail views for **Employees**, **Brands**, **Processes**, and **Pods** (with atomic bidirectional Pod ↔ Employee membership sync).
- **Ternary Resource Allocation (`Assignment`)**: Links `Employee × Brand × Process` with `allocationPercentage`, `priority`, `isPrimary`, validity date windows, and overlapping-duplicate prevention.
- **Configurable Working Rules**: Per-`(Brand, Process)` operating patterns (`EVERY_DAY`, `EVERY_DAY_EXCEPT_PUBLIC_HOLIDAYS`, `WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS`, `CUSTOM`), shift times, holiday flags, and per-weekday minimum staffing overrides (`requiredStaffByDay`).
- **Leave & Holiday Workflow**: Leave/Comp-Off requests (`PENDING` → `APPROVED`/`REJECTED`), public holiday calendars (`ALL`, `BRANDS`, `PODS`), and automatic post-approval roster impact evaluation.
- **Deterministic 10-Step Roster Engine**: Modular scheduling pipeline under `server/src/services/roster/` with scarcity-first demand sorting and fairness-weighted scoring.
- **Conflict Detection & Publish Gate**: Detects 9 conflict types across 4 severity levels (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), suggests skill-matched conflict-free backups, and blocks publishing (`409`) until mandatory violations are resolved or explicitly overridden by an Admin.
- **Interactive Roster Calendar & Targeted Editing**: Monthly & Weekly views, Company/Pod/Brand/Process/Employee filters, color-coded cells, and non-mutating **Preview Validation Impact** before saving manual edits.
- **Change Management & Audit Trail**: Targeted revalidation queue for post-generation leave approvals and chronological `RosterAuditLog` timeline.
- **Reports & CSV Export**: Live monthly employee attendance, brand staffing, process coverage, pod workload, and authenticated CSV exports.

---

## 4. Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router DOM, Axios, Context API, React Hook Form, Zod, Recharts, Lucide React, date-fns.
- **Backend**: Node.js (ESM), Express.js, MongoDB, Mongoose, JWT (`jsonwebtoken`), `bcrypt`, Zod, Helmet, CORS, `express-rate-limit`, dotenv.
- **Testing**: Vitest & Supertest (54 automated tests across 13 test suites).
- **Deployment**: Vercel (Frontend), Render / Railway (Backend), MongoDB Atlas (Database).

---

## 5. System Architecture

```text
+-------------------------------------------------------------------+
|               CLIENT (React + Vite + Tailwind CSS)                |
|  AuthContext | ToastContext | ProtectedRoute | MainLayout         |
|  Pages: Dashboard, Master Data, Assignments, Working Rules,       |
|         Leaves/Holidays, Generate Roster, Calendar, Conflicts,    |
|         Reports, Settings                                         |
|  Axios Client (VITE_API_BASE_URL, JWT Interceptor, Blob CSV)      |
+---------------------------------+---------------------------------+
                                  | HTTPS / JSON REST (/api/*)
                                  v
+-------------------------------------------------------------------+
|               SERVER (Node.js + Express REST API)                 |
|  Security: Helmet, Multi-Origin CORS, Rate Limiter, JWT + RBAC    |
|  Validation: Zod Schemas -> Controllers -> Domain Services        |
|  Scheduling Engine (services/roster/):                            |
|    availabilityChecker -> coverageChecker -> constraintValidator  |
|    -> rosterScoring -> conflictDetector -> rosterGenerator        |
|    -> rosterEditService -> changeManagementService                |
+---------------------------------+---------------------------------+
                                  | Mongoose ODM (UTC-normalized)
                                  v
+-------------------------------------------------------------------+
|                    DATABASE (MongoDB Atlas)                       |
|  Users | Employees | Pods | Brands | Processes | Assignments      |
|  WorkingRules | Leaves | Holidays | Rosters | Conflicts | Audits  |
+-------------------------------------------------------------------+
```

---

## 6. Database Relationships

```mermaid
erDiagram
    USER ||--o| EMPLOYEE : "links to"
    POD ||--o{ EMPLOYEE : "contains"
    EMPLOYEE ||--o| POD : "leads (podLeadId)"
    EMPLOYEE ||--o{ ASSIGNMENT : "allocated via"
    BRAND ||--o{ ASSIGNMENT : "staffed via"
    PROCESS ||--o{ ASSIGNMENT : "handled via"
    BRAND ||--o{ WORKING_RULE : "has rules for"
    PROCESS ||--o{ WORKING_RULE : "governed by"
    EMPLOYEE ||--o{ LEAVE : "requests"
    USER ||--o{ LEAVE : "approves"
    ROSTER ||--o{ ROSTER_ENTRY : "embeds daily entries"
    ROSTER ||--o{ CONFLICT : "produces"
    ROSTER ||--o{ ROSTER_AUDIT_LOG : "tracks changes"
```

All calendar dates (`joiningDate`, `startDate`, `endDate`, `Holiday.date`, `RosterEntry.date`) are normalized to **UTC midnight (`YYYY-MM-DDT00:00:00.000Z`)** via `toUtcMidnight` in `server/src/utils/dateUtils.js` to prevent timezone drift.

---

## 7. Project Folder Structure

```text
smart-roster-management/
├── client/
│   ├── vercel.json
│   ├── vite.config.js
│   ├── .env.example
│   └── src/
│       ├── components/
│       │   ├── common/          # DataTable, Modal, ConfirmDialog, StatCard, StatusBadge, ProtectedRoute
│       │   └── roster/          # EntryEditModal, ChangeManagementPanel
│       ├── context/             # AuthContext, ToastContext
│       ├── layouts/             # MainLayout (dark navy sidebar + header)
│       ├── pages/               # All 13 application pages + LoginPage
│       ├── services/            # Axios client & domain API wrappers
│       └── utils/               # Constants, nav definitions, weekdays
├── server/
│   ├── Procfile
│   ├── .env.example
│   ├── tests/                   # 13 Vitest + Supertest suites (54 tests)
│   └── src/
│       ├── config/              # Zod env validation & Mongoose DB lifecycle
│       ├── controllers/         # HTTP handlers
│       ├── middleware/          # authenticate, authorize, validate, errorHandler
│       ├── models/              # 12 Mongoose schemas
│       ├── routes/              # Modular Express routers
│       ├── seed/                # seedAdmin.js & full 30-employee seed.js
│       ├── services/
│       │   ├── roster/          # Scheduling, edit preview, conflict & change engines
│       │   └── ...              # Auth, master data, assignment, leave, report services
│       ├── utils/               # ApiError, asyncHandler, constants, dateUtils
│       ├── validators/          # Zod request schemas
│       ├── app.js               # Testable Express app
│       └── server.js            # DB connect + HTTP server + graceful shutdown
├── render.yaml
├── .env.example
├── .gitignore
└── package.json
```

---

## 8. API Documentation

All endpoints return `{ success: boolean, message?: string, data?: object, errors?: array }`. Protected endpoints require `Authorization: Bearer <token>`.

| Module | Method & Endpoint | Roles | Purpose |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public | API & MongoDB connection state |
| **Auth** | `POST /api/auth/login` | Public | Authenticate & issue JWT |
| | `POST /api/auth/logout` | Authenticated | Session sign-out |
| | `GET /api/auth/me` | Authenticated | Current user profile |
| | `POST /api/auth/change-password` | Authenticated | Update own password |
| | `GET /api/auth/users`, `POST /api/auth/users`, `PATCH /api/auth/users/:id/status` | `ADMIN` | Provision & manage accounts |
| **Dashboard** | `GET /api/dashboard/overview` | All (scoped) | Live KPIs, charts & action lists |
| **Employees** | `GET /api/employees`, `GET /api/employees/:id` | `ADMIN`, `POD_LEAD` | Search/filter & full profile view |
| | `POST /api/employees`, `PATCH /api/employees/:id`, `DELETE /api/employees/:id` | `ADMIN` | Create, edit & soft-deactivate |
| **Brands** | `GET /api/brands`, `GET /api/brands/:id` | `ADMIN`, `POD_LEAD` | List & brand operations view |
| | `POST /api/brands`, `PATCH /api/brands/:id`, `DELETE /api/brands/:id` | `ADMIN` | Brand CRUD & deactivation |
| **Processes** | `GET /api/processes`, `GET /api/processes/:id` | `ADMIN`, `POD_LEAD` | List & process usage view |
| | `POST /api/processes`, `PATCH /api/processes/:id`, `DELETE /api/processes/:id` | `ADMIN` | Process CRUD & deactivation |
| **Pods** | `GET /api/pods`, `GET /api/pods/:id` | `ADMIN`, `POD_LEAD` | Pod list & pod roster view |
| | `POST /api/pods`, `PATCH /api/pods/:id`, `POST /api/pods/:id/members`, `DELETE /api/pods/:id/members/:employeeId`, `DELETE /api/pods/:id` | `ADMIN` | Pod CRUD & membership sync |
| **Assignments** | `GET /api/assignments` | All (scoped) | Filterable ternary allocations |
| | `POST /api/assignments`, `PATCH /api/assignments/:id`, `DELETE /api/assignments/:id` | `ADMIN` | Create/edit with overlap guard |
| **Working Rules** | `GET /api/working-rules` | `ADMIN`, `POD_LEAD` | Brand×Process rules list |
| | `POST /api/working-rules`, `PATCH /api/working-rules/:id`, `DELETE /api/working-rules/:id` | `ADMIN` | Calendar & staffing rules |
| **Leaves & Holidays** | `GET /api/leaves`, `POST /api/leaves` | All (scoped) | List & submit `PENDING` requests |
| | `PATCH /api/leaves/:id/review` | `ADMIN`, `POD_LEAD` | Approve/Reject + roster impact check |
| | `GET /api/holidays` | All | View public holidays |
| | `POST /api/holidays`, `PATCH /api/holidays/:id`, `DELETE /api/holidays/:id` | `ADMIN` | Manage public holidays |
| **Rosters** | `GET /api/rosters`, `GET /api/rosters/:id` | All (scoped) | View monthly/filtered rosters |
| | `POST /api/rosters/generate` | `ADMIN` | Run 10-step scheduling engine |
| | `POST /api/rosters/:id/validate` | `ADMIN`, `POD_LEAD` | Re-run conflict detection |
| | `POST /api/rosters/:id/publish`, `POST /api/rosters/:id/unpublish` | `ADMIN` | Enforce publish gate / unlock |
| | `POST /api/rosters/:id/entries/preview`, `PATCH /api/rosters/:id/entries` | `ADMIN` | Preview impact & save manual edit |
| | `GET /api/rosters/:id/revalidation-plan`, `GET /api/rosters/:id/audit-logs` | `ADMIN`, `POD_LEAD` | Change queue & audit timeline |
| | `POST /api/rosters/:id/revalidate-affected` | `ADMIN` | Apply targeted leave revalidation |
| **Conflicts** | `GET /api/conflicts` | `ADMIN`, `POD_LEAD` | Filter conflicts by severity/status |
| | `PATCH /api/conflicts/:id/resolve` | `ADMIN`, `POD_LEAD` | Resolve/Acknowledge/Override (`ADMIN`) |
| **Reports** | `GET /api/reports/monthly`, `GET /api/reports/monthly/export` | `ADMIN`, `POD_LEAD` | Monthly analytics & CSV download |

---

## 9. Scheduling Algorithm Explanation

Implemented in `server/src/services/roster/rosterGenerator.js` (`buildMonthlySchedulePlan`):

1. **Preserve Manual Locks**: If regenerating a draft with `preserveManualEdits: true`, entries marked `isManuallyEdited: true` are locked first and their shift intervals/headcounts are registered.
2. **Daily Demand Evaluation**: For each UTC day in the month, `evaluateWorkingRuleForDate` checks active `WorkingRule`s against `workingDays`, `includeSundays`, `includePublicHolidays`, `Holiday` scopes, and `requiredStaffByDay` overrides.
3. **Scarcity-First Demand Ordering**: Operational `(Brand, Process)` demands are sorted ascending by the count of active assigned employees so single-resource brand specialists cover their dedicated brand before shared backups are allocated elsewhere.
4. **Hard Constraint Filtering**: Candidates must pass `evaluateEmployeeAvailability` (active, joined, no `APPROVED` leave/comp-off, not on `defaultWeeklyOffs`) and `validateCandidateAssignment` (valid assignment dates, zero overlapping dated shifts via `doDatedShiftsOverlap` including cross-midnight overnight bleed).
5. **Deterministic Fairness Scoring (`rosterScoring.js`)**:
   - `+40` for `isPrimary`
   - `+25 - (priority - 1) * 5` for assignment priority
   - `+allocationPercentage * 0.2`
   - `-monthWorkCount * 3` for workload balancing
   - `-consecutiveWorkDays * 4` (`-30` extra if `>= maxConsecutiveWorkingDays`)
   - `-15` if the date falls on `preferredWeeklyOffs`
   - `+5` continuity bonus if healthy; deterministic tie-break by `employeeCode`.
6. **Non-Working Status Assignment**: Unscheduled active employees receive `LEAVE`, `COMP_OFF`, `PUBLIC_HOLIDAY`, `WEEKLY_OFF`, or `NOT_REQUIRED`.
7. **Full Conflict Audit**: `detectRosterConflicts` validates the generated schedule and computes exact `coveragePercentage` (`filledSlots / requiredSlots`).

---

## 10. Conflict Detection & Change Management

`conflictDetector.js` detects 9 conflict types (`NO_COVERAGE`, `INSUFFICIENT_STAFFING`, `OVERLAPPING_SHIFTS`, `LEAVE_CONFLICT`, `WEEKLY_OFF_VIOLATION`, `INACTIVE_EMPLOYEE_ASSIGNED`, `EXPIRED_OR_INVALID_ASSIGNMENT`, `PROCESS_GAP_MULTI_BRAND`, `NEEDS_REVALIDATION`) across 4 severities (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), and recommends qualified conflict-free replacement IDs matching `employee.skills`.

- **Publish Gate**: `POST /api/rosters/:id/publish` re-runs validation live and blocks with `409 Conflict` if any `CRITICAL` or mandatory coverage/overlap conflict remains `OPEN` or `ACKNOWLEDGED`. Admins must resolve it or record an explicit `OVERRIDDEN` justification (preserved across revalidations via `conflictSignature`).
- **Post-Generation Leave Approval**: `evaluateLeaveImpactOnRosters` flags impacted `WORKING` entries (`needsRevalidation: true`), shifts roster status to `NEEDS_REVALIDATION`, and opens `LEAVE_CONFLICT` alerts without altering unrelated days. Admins resolve these in one click via `POST /api/rosters/:id/revalidate-affected`.

---

## 11. Environment Setup

Copy `.env.example` templates before running locally:
- `server/.env`: `PORT`, `NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_URL`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, and optional `SEED_ADMIN_*`.
- `client/.env`: `VITE_API_BASE_URL` (e.g., `http://localhost:5000/api` locally, or your Render API URL in Vercel).

---

## 12. Local Installation & Verification

```bash
# 1. Install dependencies
npm run install:all

# 2. Configure environment files
cp server/.env.example server/.env
cp client/.env.example client/.env
# Update server/.env MONGODB_URI to your MongoDB Atlas or local connection string

# 3. Seed realistic 30-employee / 10-brand / 5-pod / 4-process dataset + current month draft
npm run seed

# 4. Run automated backend tests (54 tests across 13 suites)
npm run test:server

# 5. Start backend and frontend in separate terminals
npm run dev:server
npm run dev:client
```

---

## 13. Deployment Instructions

### Database (MongoDB Atlas)
1. Create a free M0 cluster on MongoDB Atlas, create a database user, and allow network access (`0.0.0.0/0` for Render/Railway dynamic IPs).
2. Copy the SRV connection string into `MONGODB_URI`.

### Backend (Render or Railway)
1. Connect this Git repository to Render (Blueprint `render.yaml` is included at root) or Railway (set root directory to `server`, `server/Procfile` is included).
2. Set environment variables: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` (32+ random chars), `CLIENT_URL` (your Vercel URL, e.g. `https://smart-roster.vercel.app`).
3. Health check path: `/api/health`.
4. Run `npm run seed` once against the production Atlas URI (or via Render Shell) to populate demo data.

### Frontend (Vercel)
1. Import the repo into Vercel with **Root Directory** set to `client` (`client/vercel.json` handles SPA client-side route rewrites).
2. Set environment variable `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`.
3. Deploy (`npm run build` produces `dist/`).

---

## 14. Sample Login Credentials (Seed Dataset)

Default password for all seeded demo accounts (configurable via `SEED_DEMO_PASSWORD`): **`DemoPass123!`**

| Role | Email | Scope |
| :--- | :--- | :--- |
| **Admin / Operations Manager** | `admin@smartroster.local` | Full system access, roster generation, overrides & publishing |
| **Pod Lead (Pod Alpha)** | `podlead.alpha@smartroster.local` | Pod Alpha employees, pod rosters, leave approvals & conflict review |
| **Employee (Rahul Sharma - Nike)** | `rahul.sharma@smartroster.local` | Personal roster, assigned brands/processes, leave requests & holidays |

---

## 15. Limitations & Future Improvements

- **Heuristic vs. Exact Solver**: The current deterministic scarcity + fairness scoring heuristic is fast and transparent, but may not find globally optimal multi-day swaps when many cross-brand constraints collide; the modular `services/roster/` interface allows swapping in an ILP/CP-SAT solver later.
- **Shift Swaps & Notifications**: Email/Slack alerts for conflict spikes and peer-to-peer shift swap requests are natural next steps.

---

## 16. DataStraw Assessment Questions (Architectural Deep-Dive)

### 1. How did you model employees, brands, processes, pods and their relationships?
We avoided embedding brand/process assignments inside `Employee` or assuming 1:1 mappings. Instead:
- **Pods (`Pod`)** represent operational reporting teams (`1 : N` with `Employee`, tracked synchronously on both `Employee.podId` and `Pod.employeeIds`) led by a `podLeadId`.
- **Brand × Process Demand (`WorkingRule`)** decouples each `(brandId, processId)` pair's operating calendar (`operatingPattern`, `workingDays`, `includeSundays`, `includePublicHolidays`, `requiredStaffByDay`, and shift hours) so processes within the same brand operate independently.
- **Staffing Supply (`Assignment`)** is a ternary junction `(employeeId, brandId, processId)` storing `allocationPercentage`, `priority`, `isPrimary`, and `[startDate, endDate]`. Overlap validation in `assignmentService.js` rejects duplicate overlapping active allocations while permitting sequential renewals.

### 2. How does the system generate a roster and determine whether it satisfies the required constraints?
`rosterGenerator.js` (`buildMonthlySchedulePlan`) executes a deterministic 10-step daily pipeline across every UTC day of the month: locking existing manual edits, evaluating operational `(Brand, Process)` rules (`coverageChecker.js`), sorting demands by ascending candidate pool size (scarcity first), filtering candidates through `availabilityChecker.js` (active, joined, approved leaves only, weekly offs) and `constraintValidator.js` (assignment validity + `doDatedShiftsOverlap` including overnight bleed), and ranking survivors with `rosterScoring.js`. A roster is never assumed valid just because generation ran: `conflictDetector.js` audits every slot and entry afterward to compute `coveragePercentage` and emit typed `Conflict` records. Publishing is gated by `publishRosterById()`, which re-runs live validation and rejects `409 Conflict` if any mandatory violation remains `OPEN` or `ACKNOWLEDGED`.

### 3. How did you handle single-resource and multi-resource brands?
Both topologies use the exact same dynamic engine without hardcoded brand logic:
- **Single-resource brands (~80%, e.g., Nike)**: Scarcity sorting schedules constrained single-employee brands first so shared floaters aren't accidentally exhausted elsewhere. Partitioned daily shift windows (`09:00–13:00` CS, `13:00–16:00` ACC, `16:00–18:00` RET) allow one specialist to cover multiple processes for their brand cleanly without violating the non-overlapping shift rule.
- **Multi-resource brands (~20%, e.g., Mamaearth & Adidas)**: Distinct processes (`Mamaearth` CS/ACC/NDR) map to distinct `Assignment` tuples so an ACC specialist is never wrongly substituted into CS; shared processes (`Adidas` CS with 2 assigned staff) naturally provide failover when one employee takes leave/comp-off.

### 4. What happens when an employee manages all processes for a brand but is unavailable?
When Rahul (sole specialist for Nike CS, ACC, and RET) has an `APPROVED` leave or weekly off on an operational day:
1. `availabilityChecker` blocks Rahul from receiving `WORKING` entries and marks him `LEAVE` / `WEEKLY_OFF` on his calendar.
2. `conflictDetector` detects `0` filled slots against `1` required for each operational Nike process and raises `CRITICAL` `NO_COVERAGE` conflicts for that date.
3. `findSuggestedReplacements` scans active employees across the org whose `skills` contain the missing `processCode` (`CS`, `ACC`, `RET`), who are available on that date, and who have zero overlapping shifts—attaching `suggestedReplacementIds` to each conflict so the Admin can backfill with one click.

### 5. How does the system handle conflicting requirements or insufficient staffing?
It **fails transparently rather than silently**:
- If a process needs 2 staff on Monday (`requiredStaffByDay[1] = 2`) and only 1 eligible employee is available, the engine schedules the 1 available employee, computes `< 100%` coverage, and creates a `HIGH` `INSUFFICIENT_STAFFING` (or `PROCESS_GAP_MULTI_BRAND`) conflict for that exact date.
- If an employee is assigned across two brands with overlapping shift times (`09:00–18:00` vs `14:00–20:00`), `constraintValidator` assigns only the higher-scoring/higher-priority brand and flags the uncovered second brand rather than double-booking the employee.

### 6. Which parts are automated and which remain under human control?
- **Automated**: Monthly draft generation, fairness/workload balancing, holiday/weekly-off/approved-leave filtering, shift-overlap prevention, post-leave-approval roster impact detection, conflict classification, qualified backup candidate ranking, and coverage math.
- **Human-controlled**: Leave approvals/rejections (`PENDING` never auto-approves), manual roster edits (with live impact preview before saving), targeted revalidation backup selection, weekly-off overrides, mandatory conflict `OVERRIDDEN` justifications, and final `PUBLISHED` sign-off / unlocking.

### 7. What would you change if the company doubled its team and brand count?
1. **Normalize `RosterEntry` out of the `Roster` document**: At 60–200+ employees × 31 days × multiple brands, moving `entries` into an indexed `roster_entries` collection (`{ rosterId, employeeId, date, brandId, processId }`) avoids large-document BSON serialization and supports cursor pagination & partial MongoDB updates.
2. **Background job queue (BullMQ / Redis)**: Move monthly generation and full-month revalidation to async worker jobs with progress status polling so HTTP requests never time out.
3. **Incremental date-slice caching & pre-indexed lookups**: Already using in-memory maps inside `buildMonthlySchedulePlan`; adding Redis caching for static `Brand`/`Process`/`WorkingRule` lookups would keep API latency flat.

### 8. What would you improve with one additional week?
1. **Constraint Optimization Solver (CP-SAT / Min-Cost Flow)**: Add a secondary optimization pass after greedy scarcity allocation to perform swap-chains (e.g., shifting a flexible cross-brand employee from Brand X to cover a single-resource Brand Y gap while backfilling Brand X).
2. **Integration tests against `mongodb-memory-server`**: Run full Mongoose index/transaction tests in CI without mocks.
3. **Real-time Notifications & Shift Swap Requests**: WebSocket/email alerts when a newly approved leave impacts a `PUBLISHED` roster, plus employee-initiated shift-swap workflows reviewed by Pod Leads.
