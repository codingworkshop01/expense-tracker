# FinTrack PWA — Personal Finance & Expense Tracker

An offline-first Personal Finance & Expense Tracker built as a responsive Web App and installable Progressive Web App (PWA).

## Tech Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui-style Radix primitives, Recharts, React Hook Form + Zod
- **Offline Storage & Sync:** Dexie.js (IndexedDB) + idempotent outbox queue (`client_id`) + automatic reconnect sync
- **Backend & Auth:** Supabase (PostgreSQL, Row Level Security, Email/Password, Google OAuth, Password Recovery)
- **PWA:** `vite-plugin-pwa` (Workbox offline shell, standalone manifest, custom icons, SW update prompt)
- **Exports:** CSV (RFC-4180) & PDF (`jspdf` + `jspdf-autotable`)

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure Supabase (for Cloud Auth & Sync):**
   - Create a project on [Supabase](https://supabase.com).
   - Run the migration SQL in `supabase/migrations/001_initial_schema.sql` in the Supabase SQL Editor.
   - Enable Google OAuth under **Authentication -> Providers -> Google** if desired.
   - Copy `.env.example` to `.env` and fill in your project URL and public anon key:
     ```env
     VITE_SUPABASE_URL=https://your-project-ref.supabase.co
     VITE_SUPABASE_ANON_KEY=your-public-anon-key
     ```
   > **Note:** Without `.env`, the app automatically supports **Offline Local Workspace** mode using IndexedDB so every feature works locally right away.

3. **Run in development:**
   ```bash
   npm run dev
   ```

4. **Run tests & production build:**
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```
