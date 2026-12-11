# FinTrack PWA — System Architecture & Development Plan

## 1. Overview & Goals
FinTrack PWA is a production-ready, offline-first Personal Finance & Expense Tracker built as a responsive web application and installable Progressive Web App (PWA).

Core architectural principles:
1. **Local-First UX (Zero-Latency UI):** All reads and writes hit IndexedDB (via **Dexie.js**) first so the app works instantaneously both online and offline.
2. **Reliable Synchronization Engine:** Every mutation (`create`, `update`, `delete`) is persisted in a durable `syncQueue` outbox with a client-generated UUID (`id` / `client_id`) for idempotency, exponential backoff retries, version-based conflict handling, and visible `synced` / `pending` / `error` status badges.
3. **Strict Multi-Tenant Security:** Supabase PostgreSQL enforces Row Level Security (RLS) on every user-owned table (`auth.uid() = user_id`). Frontend code only uses the public `VITE_SUPABASE_ANON_KEY`; no service role keys exist anywhere in client code.
4. **Input & Financial Validation:** All forms and API payloads are validated with **Zod** + **React Hook Form**, and financial calculations use integer-cent / rounded decimal arithmetic (`Math.round(n * 100)`) to avoid floating-point drift.

---

## 2. Technology Stack
| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Frontend | React 18 + TypeScript + Vite | Fast SPA & strict type safety |
| Styling & UI | Tailwind CSS + shadcn/ui + Lucide Icons | Minimal, responsive fintech UI, dark/light theme |
| Forms & Validation | React Hook Form + Zod | Schema-driven validation & type inference |
| Charts | Recharts | Income vs Expense trends, category breakdowns |
| Offline DB | Dexie.js (IndexedDB) | Local persistence, reactive queries (`useLiveQuery`), outbox queue |
| Backend & Auth | Supabase (PostgreSQL + Auth + RLS) | Email/Password, Google OAuth, password recovery, cloud persistence |
| PWA | `vite-plugin-pwa` (Workbox) | Web App Manifest, custom icons, service worker, offline shell, update prompt |
| Exports | `jspdf` + `jspdf-autotable` + RFC-4180 CSV | Financial report PDF & CSV downloads |
| Testing | Vitest + Testing Library + `fake-indexeddb` | Unit & integration tests for math, Dexie, sync, budgets, exports, UI |

---

## 3. Application Architecture

```
+-------------------------------------------------------------------+
|                        React UI Layer (PWA)                       |
|  Desktop Sidebar / Mobile Bottom Nav + Quick Entry + Theme Toggle |
|  Pages: Dashboard | Transactions | Budgets | Reports | Settings   |
+---------------------------------+---------------------------------+
                                  |
                     useLiveQuery / Hooks & Stores
                                  v
+-------------------------------------------------------------------+
|               Local Data & Offline Sync Engine (Dexie)            |
|  Tables: transactions, categories, paymentMethods, budgets,       |
|          recurringRules, profile, syncQueue                       |
|  - Optimistic local writes (syncStatus: 'pending' | 'synced')     |
|  - Idempotent client_id (UUID) deduplication                      |
|  - Conflict resolution (version check + server/last-write merge)  |
|  - Auto-sync on `online` event, visibility change, & manual trigger|
+---------------------------------+---------------------------------+
                                  |
                      HTTPS (Supabase JS Client)
                                  v
+-------------------------------------------------------------------+
|              Supabase Cloud (Auth + PostgreSQL + RLS)             |
|  - Auth: Email/Password, Google OAuth, Password Recovery          |
|  - Tables: profiles, categories, payment_methods, budgets,        |
|            recurring_rules, transactions (with soft-delete)       |
|  - RLS policies + unique(user_id, client_id) + updated_at triggers|
+-------------------------------------------------------------------+
```

### Offline Sync Protocol
1. **Create / Edit / Delete Offline:**
   - Mutation updates the Dexie entity table immediately with `syncStatus = 'pending'` and stamps `updatedAt = new Date().toISOString()`.
   - Soft deletes set `deletedAt` locally so the deletion propagates to Supabase instead of being overwritten during pull.
   - An entry is pushed (or coalesced) into `syncQueue` (`entity`, `entityId`, `operation`, `payload`, `retryCount`, `lastError`).
2. **Deduplication & Idempotency:**
   - Every transaction and budget carries a client-generated `id` (UUID v4) and `clientId` (UUID v4).
   - PostgreSQL enforces `UNIQUE (user_id, client_id)` on `transactions` and `budgets`, so retried `upsert(..., { onConflict: 'user_id,client_id' })` never creates duplicate records.
3. **Conflict Resolution:**
   - Each mutable row maintains a monotonic `version` integer and `updated_at` timestamp.
   - During push, if the remote row has a newer `version` and conflicting edits, the sync engine records the conflict metadata, applies deterministic last-write-wins or surfaces a conflict notice, and reconciles local state with the canonical server row.
4. **Recurring Transactions Materialization:**
   - Active `recurring_rules` with `next_run_date <= today` are materialized into concrete `transactions` using a deterministic `client_id` (derived from `ruleId + occurrenceDate`), ensuring neither offline devices nor multi-tab sessions double-generate recurring entries.

---

## 4. Folder Structure
```
Expenes-Tracker/
├── docs/
│   └── ARCHITECTURE.md
├── public/
│   ├── icons/                 # Custom 192x192, 512x512, maskable & apple-touch icons
│   └── favicon.svg
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql
├── src/
│   ├── components/
│   │   ├── ui/                # Reusable shadcn/ui primitives
│   │   ├── layout/            # Desktop Sidebar, Mobile BottomNav, Header, SyncBadge, ThemeToggle
│   │   ├── pwa/               # InstallBanner & SW UpdatePrompt
│   │   ├── transactions/      # TransactionForm, TransactionList, FilterBar, RecurringModal
│   │   ├── budgets/           # BudgetCard, BudgetForm, AlertBanner
│   │   ├── charts/            # IncomeExpenseChart, CategoryPieChart
│   │   └── auth/              # AuthForm, ProtectedRoute
│   ├── lib/
│   │   ├── db.ts              # Dexie schema & database instance
│   │   ├── sync.ts            # Outbox sync engine, conflict & retry logic
│   │   ├── recurring.ts       # Recurring transaction scheduler/materializer
│   │   ├── supabase.ts        # Supabase client & env validation
│   │   ├── finance.ts         # Precision math, budget progress, report aggregations
│   │   ├── export.ts          # CSV & PDF report generators
│   │   ├── validations.ts     # Zod schemas
│   │   └── utils.ts           # Currency, date, className helpers
│   ├── hooks/                 # useAuth, useNetworkStatus, useSync, useTheme, usePWAInstall
│   ├── pages/                 # Dashboard, Transactions, Budgets, Reports, Settings, Auth, ResetPassword
│   ├── types/                 # Shared TypeScript interfaces & DB types
│   └── test/                  # Vitest + Testing Library + fake-indexeddb test suites
├── .env.example
├── index.html
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── vite.config.ts
```

---

## 5. Phased Development Plan
1. **Phase 1 — Foundation & Database Design:** Architecture doc, normalized PostgreSQL schema with RLS & triggers (`001_initial_schema.sql`), Vite + React + TypeScript + Tailwind + shadcn/ui setup.
2. **Phase 2 — Offline Database & Sync Engine:** Dexie.js schema, outbox `syncQueue`, idempotent upsert/soft-delete sync, network listener, conflict & failure handling, recurring materializer.
3. **Phase 3 — Authentication & Security:** Email/password auth, Google OAuth, password recovery, user profile & currency/theme preferences, route protection, plus seamless local-offline session continuity.
4. **Phase 4 — Core Finance Features:**
   - **Dashboard:** Balance, income, expenses, monthly savings, recent transactions, Recharts visualizations.
   - **Transactions:** Full CRUD, custom categories, payment methods, notes, date filtering, search, sorting, recurring transactions.
   - **Budgets:** Overall monthly & category-based budgets, spending progress bars, threshold alerts, remaining calculations.
   - **Reports:** Daily/weekly/monthly/yearly breakdowns, category analytics, CSV & PDF export.
5. **Phase 5 — Responsive UI/UX & PWA:** Desktop sidebar, mobile bottom bar + quick-add FAB, dark/light theme, custom icons, `vite-plugin-pwa` manifest, offline shell, SW update management.
6. **Phase 6 — Automated Testing & Verification:** Comprehensive Vitest suites covering financial math, Zod schemas, Dexie CRUD, offline queue & deduplication, sync conflict/retry, recurring generation, budgets, CSV/PDF export, and UI components, plus production `vite build` verification.
