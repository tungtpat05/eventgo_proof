<div align="center">

# EventGo Proof

**B2B SaaS platform for event campaign management, field evidence collection, and acceptance reporting.**

[![Live Demo](https://img.shields.io/badge/Production-eventgo--proof.stup.id.vn-18181B?style=flat-square)](https://eventgo-proof.stup.id.vn)
[![Next.js](https://img.shields.io/badge/Next.js-16.3-18181B?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5_Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-0F172A?style=flat-square&logo=tailwind-css&logoColor=38BDF8)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_&_Auth-18181B?style=flat-square&logo=supabase&logoColor=3ECF8E)](https://supabase.com/)
[![payOS](https://img.shields.io/badge/Payment-VietQR_payOS-0F172A?style=flat-square)](https://payos.vn/)

</div>

**EventGo Proof** digitizes the end-to-end lifecycle of brand activation campaigns (Brand Activations, Booths, Roadshows, Trade Marketing): from campaign initialization and site-level staff assignments to GPS-stamped field photo capture, multi-round compliance reviews, and A4 PDF / Excel acceptance deliverables.

---

## Production Environment

Live deployment is available at **[https://eventgo-proof.stup.id.vn](https://eventgo-proof.stup.id.vn)**.

> [!NOTE]
> Authentication uses **Google OAuth 2.0** via Supabase Auth. Sign in with any Google account to provision your profile automatically and test campaign creation, field submission, or approval workflows.

<img width="1916" height="902" alt="EventGo Proof dashboard overview" src="https://github.com/user-attachments/assets/82d98223-4a8f-45be-b490-2fe4975e426b" />

---

## Core Workflow

```mermaid
flowchart LR
    A["1. Campaign Setup<br/>(5-Step Wizard / AI Brief)"] --> B["2. Locations & Booths<br/>(Manual / Excel & CSV Import)"]
    B --> C["3. Checklists & Staffing<br/>(Presets / Supervisor & Approver)"]
    C --> D["4. Field Evidence Capture<br/>(Mobile PWA, GPS + Watermark, Offline Queue)"]
    D --> E["5. Multi-Round Review<br/>(Approve / Revision per Round)"]
    E --> F["6. Acceptance & Reports<br/>(A4 PDF, 2-Sheet Excel, Multi-Campaign)"]
```

---

## Key Capabilities

### 1. Campaign Setup & AI Brief Builder
- **5-Step Campaign Wizard (`/campaigns/[id]/wizard`)**: Configure campaign metadata, acceptance counterparty details, locations/booths, inspection checklists, and personnel assignments in one flow.
- **Preset Checklist Templates**: Load standardized inspection criteria across core categories (booth structure, brand identity, POSM & giveaways, merchandising display, and PG/PB staffing).
- **Bulk Excel / CSV Import (`/locations/import`)**: Import locations and booths using `.xlsx` / `.csv` templates (up to `2,000` rows per import), with automatic duplicate-location merging and per-booth deadlines.
- **Clone Campaign (`STARTER`+)**: Duplicate an existing campaign skeleton (metadata, locations, booths without deadlines, and checklists) into a fresh `DRAFT` campaign without copying members or past submissions.
- **AI Brief-to-Campaign Builder (`PRO` — `/campaigns/new?mode=ai`)**: Parse event briefs via Google Gemini from text (up to `30,000` characters) or files (`.pdf`, `.docx`, `.txt`, `.md`, and `.jpg`/`.jpeg`/`.png`/`.webp` images up to `4 MB`, with automatic client-side Canvas compression for images `> 2.5 MB`). Provides an inline editable preview and creates a `DRAFT` campaign directly at Wizard Step 4. Includes bilingual `.docx` brief templates under `public/templates/`.

### 2. Field Operations & Offline PWA
- **Mobile-First Submission (`/locations/[id]/submit`)**: Streamlined on-site interface supporting direct camera capture and device gallery selection.
- **Client-Side Compression & Canvas Watermark**: Resizes photos via HTML5 Canvas to a maximum dimension of `1600px` (JPEG quality `0.85`), burns in timestamp (`GMT+7`), GPS coordinates, location/booth name, and Supervisor name, and uploads directly to Cloudinary CDN using server-signed parameters.
- **Offline Evidence Queue (PWA & IndexedDB)**: Backed by Web App Manifest, Service Worker (`public/sw.js`), and `/~offline` fallback; saves drafts locally in `IndexedDB` (`Not yet submitted (Offline)`) when cellular reception drops and auto-syncs once connectivity returns.
- **Operational Independence**: Field Supervisors can submit booth evidence uninterrupted even when invited Approvers have not yet signed in with Google for the first time (`Pending Activation`).

### 3. Multi-Round Review & Audit Trail
- **Round-Based Inspection**: Compare evidence submissions across rounds with high-resolution zoom inspection.
- **Two-Way Feedback & Audit History**: Approvers can mark items **Approved** or request **Revision** with mandatory feedback notes; every review action, reviewer identity, and timestamp is recorded in `approval_history`.

### 4. Acceptance Reports & Reconciliation (`MANAGER`)
- **A4 Vector Acceptance Report (`/reports`)**: Print-ready layout powered by CSS `@media print` (`@page { size: A4 }`) featuring a cover sheet, compliance summary, `eager`-loaded evidence photo grid, and sign-off blocks. Available to `MANAGER` across all tiers.
- **2-Sheet Reconciliation Excel Export (`.xlsx` — `STARTER`+)**: Generated via SheetJS with **Sheet 1 (Location Summary)** and **Sheet 2 (Booth, Checklist, Image URL, and Approver Details)**.
- **Multi-Campaign Aggregate Reports (`PRO` — `/reports?mode=multi`)**: Cross-campaign KPIs, `ACTIVE`/`COMPLETED` campaign comparison tables, location rollups, and consolidated Excel exports.

### 5. Subscription Plans & PayOS VietQR Billing
- **Unified Entitlement Matrix (`PLAN_CAPABILITIES`)**: Synchronized from `subscription_plan_configs` across Landing (`/`), Billing (`/settings/billing`), and Admin (`/admin/plans`), enforcing `max_active_campaigns` only with no secondary booth or participant caps.

| Capability / Quota | FREE (`0 VND`) | STARTER (`2,000 VND/month`) | PRO (`5,000 VND/month`) |
| :--- | :---: | :---: | :---: |
| Simultaneous active campaigns (`max_active_campaigns`) | **2** | **5** | **20** |
| Booths & campaign participants | Unlimited | Unlimited | Unlimited |
| Preset checklist templates | Included | Included | Included |
| A4 Photo Acceptance Report (PDF) | Included | Included | Included |
| Detailed Reconciliation Excel Export (`.xlsx`) | — | Included | Included |
| Clone campaign | — | Included | Included |
| Multi-campaign aggregate reports | — | — | Included |
| AI Brief-to-Campaign Builder | — | — | Included |
| 24/7 technical support | — | — | Included |

- **Checkout & Lifecycle**: Dynamic VietQR payment links via `payOS`, cryptographic webhook verification (`POST /api/webhooks/payos`), cumulative `30`-day extension when renewing the same tier early, manual approve/reject reconciliation for `PENDING` transactions in Admin, and automatic downgrade to `FREE` limits upon expiration.

### 6. System Admin Console & Bilingual i18n
- **System Admin Portal (`/admin`)**: Isolated monochrome console (`admin.css`) for `profiles.is_system_admin`, providing revenue & conversion analytics, transaction reconciliation, subscription management, plan configuration, payout settings, checklist template library, admin directory, and one-click view switching between Admin Console and Client Workspace.
- **Bilingual Support (`vi` / `en`)**: Full localization via `next-intl` across 11 JSON namespaces (`messages/{vi,en}/`), plus transactional invitation emails via SMTP (`Nodemailer`).

---

## RBAC & Data Isolation

Operational roles are strictly scoped per campaign via `campaign_members`, isolated from global platform administration:

| Role | Scope | Core Permissions |
| :--- | :--- | :--- |
| `MANAGER` | Campaign-scoped | Create/edit campaigns, import locations, manage members/assignments, activate or clone campaigns, export PDF/Excel reports, and manage personal subscription quota. |
| `SUPERVISOR` | Assigned booths | View assigned booths, capture/upload geotagged field evidence, and resubmit revisions. |
| `APPROVER` | Assigned booths / submissions | Inspect assigned booth evidence, approve submissions, or request revisions with reasons. |
| `System Admin` | Global (`profiles.is_system_admin`) | Access `/admin`, monitor platform metrics and subscriptions, manually reconcile VietQR transactions, and manage global plans & checklist templates. |

All queries and mutations are enforced server-side in **Server Actions / Use Cases** and backed by **PostgreSQL Row-Level Security (RLS)** policies and atomic RPCs.

---

## Tech Stack & Architecture

### Tech Stack

| Layer | Technologies |
| :--- | :--- |
| Framework & Runtime | Next.js `16.3.8` (App Router, RSC, Server Actions, Turbopack), React `19.2.8`, TypeScript `5` (Strict) |
| UI & Validation | Tailwind CSS `v4`, Lucide Icons (`lucide-react`), React Hook Form, Zod `v4` |
| Database & Auth | Supabase PostgreSQL (RLS, Triggers, Atomic RPCs), `@supabase/ssr` (Google OAuth 2.0) |
| AI & Document Parsing | `@google/genai` (Gemini), `mammoth` (`.docx`) |
| Media & Payments | Cloudinary CDN (Direct Signed Upload), `@payos/node` + `qrcode` (VietQR) |
| Reporting & Email | `xlsx` (SheetJS), CSS `@media print` A4 PDF, `nodemailer` (SMTP) |
| i18n & Hosting | `next-intl` (`vi` / `en`), Vercel (`sin1`) |

### Repository Layout (Pragmatic Clean Architecture)

```text
├── messages/                 # Bilingual vi/ and en/ catalogs (11 JSON namespaces)
├── public/                   # Service worker (sw.js), PWA icons, and .docx brief templates
├── src/
│   ├── app/                  # App Router: (dashboard), (admin), (auth), ~offline, api/
│   ├── application/          # Use cases, authorization guards, and Zod validation schemas
│   ├── components/           # Shared UI primitives, header, sidebar, and data tables
│   ├── config/               # Type-safe environment configuration (env.ts)
│   ├── domain/               # Core entities, enums, domain errors, constants, and repository ports
│   ├── features/             # Feature slices (campaigns, evidence, reports, admin, etc.)
│   ├── i18n/                 # next-intl configuration and locale switching actions
│   ├── infrastructure/       # Adapters: supabase, cloudinary, payos, excel, ai, services
│   ├── lib/                  # Shared utilities, i18n presenters, and offline IndexedDB queue
│   └── types/                # Generated Supabase database types
├── supabase/migrations/      # 19 SQL migration files (schema, RLS, triggers, RPCs)
└── tests/                    # Automated test suite executed with tsx
```

---

## Local Development Setup

### 1. Prerequisites
- **Node.js**: `>= 18.18` (**Node.js 20 LTS** or **22 LTS** recommended)
- **npm** (bundled with Node.js)
- **Supabase** and **Cloudinary** accounts (required); **payOS**, **SMTP**, and **Google Gemini API** keys (optional depending on flows tested)

### 2. Install Dependencies
```bash
git clone https://github.com/tungtpat05/eventgo_proof.git
cd eventgo_proof
npm install
```

### 3. Configure Environment Variables
Copy the example environment file into `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

```env
# Supabase (Required)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Cloudinary (Required for field evidence uploads)
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-cloudinary-api-key
CLOUDINARY_API_SECRET=your-cloudinary-api-secret

# PayOS Open Banking VietQR (Optional for payment flows)
PAYOS_CLIENT_ID=your-payos-client-id
PAYOS_API_KEY=your-payos-api-key
PAYOS_CHECKSUM_KEY=your-payos-checksum-key

# Application URL
NEXT_PUBLIC_APP_URL=http://localhost:3000

# SMTP Email (Optional for invitation emails)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-google-app-password
SMTP_FROM="EventGo Proof" <your-email@gmail.com>

# Google Gemini AI (Optional for PRO AI Brief Builder)
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
```

> [!IMPORTANT]
> In **Supabase Dashboard** -> **Authentication** -> **Providers**, enable **Google** and register `http://localhost:3000/auth/callback` under **Redirect URLs**.

### 4. Apply Database Migrations
Push all migrations with the Supabase CLI:

```bash
npx supabase db push
```

<details>
<summary>All 19 SQL migrations in <code>supabase/migrations/</code> (execution order)</summary>

1. `20261002000001_initial_schema.sql`
2. `20261002000002_rls_policies.sql`
3. `20261002000003_seed_data.sql`
4. `20261006000001_campaign_wizard_and_templates.sql`
5. `20261007000001_add_campaign_insert_policy.sql`
6. `20261007000002_fix_all_rls_policies.sql`
7. `20261019000001_subscription_and_system_admin.sql`
8. `20261019000002_subscription_plan_configs.sql`
9. `20261019000003_fix_subscription_and_transaction_rls.sql`
10. `20261019000004_fix_system_admin_invites_constraint.sql`
11. `20261021000001_support_pending_assignments_and_invites.sql`
12. `20261026000001_secure_activation_readiness_rpc.sql`
13. `20261026000002_atomic_personnel_management_and_invites.sql`
14. `20261104000001_performance_indexes_and_rls_optimization.sql`
15. `20261106000001_evidence_geotagging_and_timestamp.sql`
16. `20261106000002_decouple_submission_approvers.sql`
17. `20261107000001_evidence_rounds_and_history_tracking.sql`
18. `20261224000001_audit_p0_security_and_activation.sql`
19. `20261225000001_allow_campaign_cascade_delete_in_manager_trigger.sql`

</details>

### 5. Start the Development Server
```bash
npm run dev
```

Open `http://localhost:3000`. When running with `NODE_ENV=development`, `GET /api/dev-login?userId=<profile_uuid>&redirect=/dashboard` is available to switch local test personas quickly.

---

## Testing & Quality Verification

```bash
# Run TypeScript strict type-checking
npx tsc --noEmit

# Run the automated test suite (tests/*.test.ts)
npm test

# Run ESLint
npm run lint

# Verify production build
npm run build
```

Test coverage under `tests/` spans:
- **Billing, Payments & AI Brief**: `plan-feature-matrix.test.ts`, `plan-ui-matrix.test.ts`, `payos-webhook-validation.test.ts`, `billing-queries.test.ts`, `ai-brief-schema.test.ts`, `gemini-brief-parser.test.ts`, `parse-brief-route.test.ts`, `create-campaign-from-ai-draft.test.ts`.
- **Campaigns, RBAC & Database Contracts**: `activate-campaign.test.ts`, `clone-campaign.test.ts`, `batch-assignment-protection.test.ts`, `p0-database-migration-contract.test.ts`, `enum-presenters-and-operational-independence.test.ts`.
- **Reporting, PWA & i18n**: `report-export.test.ts`, `reports-gating.test.ts`, `multi-campaign-reports.test.ts`, `offline-evidence-queue.test.ts`, `service-worker-contract.test.ts`, `i18n-catalog-parity.test.ts`.

---

## Production Deployment (Vercel)

Configured for the Singapore region (`sin1` in `vercel.json`) to minimize latency with Supabase and regional traffic:

1. Connect the repository in [Vercel](https://vercel.com/).
2. Configure all production environment variables matching `.env.example`, setting `NEXT_PUBLIC_APP_URL` to your production domain (e.g. `https://eventgo-proof.stup.id.vn`).
3. Add `https://<domain>/auth/callback` to Supabase Auth **Redirect URLs** and point your payOS webhook to `https://<domain>/api/webhooks/payos`.
4. Deploy from your release branch.

---

## License

Proprietary software owned by the **EventGo Proof** team. All rights reserved.
For technical issues or feedback, please open an Issue in this repository.
