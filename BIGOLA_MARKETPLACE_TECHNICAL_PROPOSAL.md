# Big Ola Virtual Currency Marketplace & Distribution Platform — Technical Proposal

**Document Status:** Phase 1 Technical Proposal — Approved for Phase 2 Foundation (Updated with confirmed `bigola2823` username & disbursement safety correction)  
**Target Operator / Primary Supplier:** `bigola2823` *(Confirmed)*  
**Primary Currency:** LagosLife In-Game Naira  
**Initial Account Topology:** 1 Main Treasury Account (`bigola2823`) + 4 Reserve Accounts (70T target per reserve account = 280T initial active reserve, expandable)  
**Deployment Model:** Standalone, separate application (operationally and code-isolated from the existing `moneysender` app)

---

## Executive Summary

This proposal defines the architecture, data model, workflows, UI/UX direction, disbursement engine, security posture, and phased delivery plan for a new, dedicated virtual currency marketplace and distribution platform for **`bigola2823`**.

The platform transforms manual LagosLife currency selling into a structured digital commerce operation with:
1. **A Customer Marketplace** for purchasing LagosLife Naira via direct bank transfer, tracking orders, and booking delivery slots.
2. **A Private Owner Dashboard** for Big Ola to verify bank transfers, manage treasury/reserve accounts, configure pricing and Category B commission rules, and monitor fulfilment and revenue splits.
3. **A Partner Dashboard** for sales partners to generate referral links/codes, track permanently attributed customers, and monitor real-time Category A (50/50) and configurable Category B entitlements.
4. **An Isolated Disbursement Engine** that learns from the existing `moneysender` (`server.js` + `pipeline_*.js`) codebase while fixing its concurrency, idempotency, persistence, and restart-recovery limitations.

---

## 1. Architecture Overview

The system is designed as a **modular monolith + dedicated background worker** (with an optional isolated disbursement microservice boundary) backed by **PostgreSQL** and **Redis/BullMQ**.

```mermaid
flowchart TB
    subgraph Clients["Three Separate Web Interfaces"]
        CUST["Customer Marketplace<br/>(Public + Authenticated Buyers)"]
        PART["Partner Dashboard<br/>(Referral & Commission Portal)"]
        OWN["Owner Dashboard<br/>(Big Ola Private Admin)"]
    end

    subgraph Edge["API & Auth Gateway (Next.js / Fastify API)"]
        API["REST / JSON API + RBAC Middleware"]
        SSE["SSE / WebSocket Live Order & Queue Stream"]
        AUTH["Session Auth (Argon2id + HTTP-Only Cookies + 2FA)"]
    end

    subgraph Core["Core Domain Services (Transactional PostgreSQL)"]
        ORD["Order & Booking Service"]
        PAY["Bank Transfer & Proof Verification Service"]
        ATT["Permanent Referral Attribution Engine"]
        COM["Dual-Category Commission & Ledger Service"]
        INV["Treasury & Reserve Inventory Service"]
    end

    subgraph Worker["Isolated Disbursement Worker Service"]
        DISP["Disbursement Coordinator & Chunk Planner"]
        LOCK["Per-Account FIFO Mutex & 30.5s Precision Gate"]
        LL["LagosLife API Adapter<br/>(GET /api/save, POST /api/send, 2FA)"]
    end

    subgraph Data["Persistence & Queue"]
        PG[("PostgreSQL<br/>(ACID Ledger, Orders, Audit Logs)")]
        REDIS[("Redis<br/>(BullMQ Queues, Distributed Locks, Cooldown State)")]
        OBJ[("Object Storage (S3/R2)<br/>(Payment Receipts / Proof Images)")]
    end

    CUST & PART & OWN --> API
    CUST & PART & OWN --> SSE
    API --> AUTH
    AUTH --> ORD & PAY & ATT & COM & INV
    ORD & PAY & ATT & COM & INV --> PG
    PAY --> OBJ
    ORD --> REDIS
    REDIS --> DISP
    DISP --> LOCK --> LL
    DISP --> PG
    DISP --> SSE
```

### Key Architectural Decisions
- **Complete Separation from Legacy `moneysender`:** The existing `moneysender` `server.js` mixes transfer routes with unrelated social/Gist/VBook/VGram endpoints and stores state in flat JSON files (`jobs.json`, `ledger.json`). The new platform shares **zero** runtime state, databases, or admin endpoints with `moneysender`.
- **Single Source of Truth in PostgreSQL:** All orders, inventory reservations, bank transfer verifications, referral attributions, commission entitlements, and disbursement chunks live in ACID-compliant PostgreSQL tables.
- **Double-Entry Financial & Inventory Ledger:** Balances, entitlements, and in-game currency movements are recorded as immutable ledger entries rather than mutable overwrites, preventing double-counting and enabling full reconciliation.

---

## 2. Recommended Technology Stack

| Layer | Recommended Choice | Rationale |
| :--- | :--- | :--- |
| **Frontend Framework** | **Next.js (App Router, TypeScript)** | Supports SEO-friendly public marketplace pages, fast SSR/CSR dashboards for Owner & Partner portals, and strict route/layout separation across the 3 UIs. |
| **UI & Styling** | **Tailwind CSS + Radix UI / shadcn/ui + Lucide Icons** | Clean, accessible, mobile-first component primitives with full control over custom dark/light fintech aesthetics. |
| **Backend API** | **Node.js (TypeScript) — Fastify or NestJS** *(or Next.js Route Handlers + dedicated Worker)* | Fastify/Node TypeScript matches the existing `moneysender` Node ecosystem (`fetch`, ESM) while adding strict schema validation (Zod), TypeScript safety, and clean separation between web API and worker processes. |
| **Database** | **PostgreSQL 16 + Prisma (or Drizzle ORM)** | Essential for transactional `SELECT ... FOR UPDATE` inventory locking, financial precision (`NUMERIC(24,2)` / `BIGINT`), and relational integrity across customers, partners, orders, and chunks. |
| **Queue & Locking** | **Redis + BullMQ** | Reliable persistent job queues, delayed/scheduled retries, distributed per-account locks, and automatic recovery of interrupted jobs on worker restart. |
| **File Storage** | **S3-compatible Object Storage (Cloudflare R2 / AWS S3)** | Encrypted, private storage for customer bank transfer proof screenshots/PDFs with signed short-lived URLs for Owner review. |
| **Real-Time Updates** | **Server-Sent Events (SSE)** | Lightweight live order progress (`X / Y chunks sent`) for customers and live queue/account health telemetry for Big Ola without WebSocket complexity. |
| **Secrets & Encryption** | **AES-256-GCM envelope encryption** (app-level key in KMS/env) | Encrypts LagosLife session cookies, PINs, and 2FA secrets at rest in PostgreSQL; never logged or returned to clients. |

---

## 3. Database Schema

All monetary values use exact integer/decimal types:
- **Real-world Naira (₦):** `BIGINT` in **kobo** (`amount_kobo`) or `NUMERIC(18,2)` to avoid floating-point rounding errors.
- **In-Game LagosLife Naira:** `NUMERIC(30,0)` (since 70 trillion = `70,000,000,000,000` per reserve account, well within `NUMERIC(30,0)` and `BIGINT` up to `9.22 × 10^18`, though `NUMERIC(30,0)` safely supports multi-quadrillion totals).

```mermaid
erDiagram
    USERS ||--o| PARTNERS : "has profile"
    USERS ||--o| CUSTOMERS : "has profile"
    PARTNERS ||--o{ CUSTOMERS : "permanently attributed"
    CUSTOMERS ||--o{ ORDERS : "places"
    ORDERS ||--o{ PAYMENT_PROOFS : "submits"
    ORDERS ||--o| COMMISSION_RECORDS : "generates"
    ORDERS ||--o{ DISBURSEMENT_JOBS : "fulfilled by"
    GAME_ACCOUNTS ||--o{ DISBURSEMENT_CHUNKS : "sends"
    DISBURSEMENT_JOBS ||--o{ DISBURSEMENT_CHUNKS : "splits into"
    GAME_ACCOUNTS ||--o{ INVENTORY_LEDGER : "tracks"
    USERS ||--o{ AUDIT_LOGS : "performs"

    USERS {
        uuid id PK
        string email UK
        string phone UK
        string password_hash
        enum role "CUSTOMER | PARTNER | OWNER | OPS_ADMIN"
        boolean mfa_enabled
        timestamp created_at
    }

    PARTNERS {
        uuid id PK
        uuid user_id FK
        string referral_code UK
        string display_name
        enum status "ACTIVE | SUSPENDED"
        timestamp created_at
    }

    CUSTOMERS {
        uuid id PK
        uuid user_id FK "nullable for offline-registered"
        string full_name
        string lagoslife_username
        enum category "CATEGORY_A_PARTNER | CATEGORY_B_BIGOLA"
        uuid attributed_partner_id FK "nullable, immutable without audit"
        timestamp attributed_at
        string attribution_source "REF_LINK | REF_CODE | OWNER_OFFLINE | PARTNER_OFFLINE"
    }

    ORDERS {
        uuid id PK
        string order_number UK
        uuid customer_id FK
        enum customer_category "CATEGORY_A_PARTNER | CATEGORY_B_BIGOLA"
        uuid partner_id FK "snapshot at order creation"
        string recipient_lagoslife_username
        numeric game_amount_requested
        numeric game_amount_delivered
        bigint fiat_amount_kobo
        enum status "AWAITING_PAYMENT | PROOF_SUBMITTED | PAYMENT_VERIFIED | QUEUED | DISBURSING | PARTIALLY_FULFILLED | COMPLETED | CANCELLED | EXPIRED | REFUNDED"
        timestamp scheduled_window_start
        timestamp scheduled_window_end
        timestamp created_at
    }

    PAYMENT_PROOFS {
        uuid id PK
        uuid order_id FK
        string bank_reference
        string sender_account_name
        bigint claimed_amount_kobo
        string proof_file_key
        enum verification_status "PENDING | APPROVED | REJECTED"
        uuid verified_by FK
        string rejection_reason
        timestamp verified_at
    }

    COMMISSION_RULES {
        uuid id PK
        enum category "CATEGORY_A_PARTNER | CATEGORY_B_BIGOLA"
        numeric partner_share_bps "5000 for Cat A; NULL/configurable for Cat B"
        numeric owner_share_bps "5000 for Cat A; NULL/configurable for Cat B"
        boolean is_active
        uuid configured_by FK
        timestamp effective_from
    }

    COMMISSION_RECORDS {
        uuid id PK
        uuid order_id FK
        uuid partner_id FK
        enum category
        bigint gross_fiat_kobo
        bigint partner_entitlement_kobo "nullable if Cat B unconfigured"
        bigint owner_entitlement_kobo "nullable if Cat B unconfigured"
        enum settlement_status "PENDING_RULE | ACCRUED | SETTLED | REVERSED"
        uuid rule_id FK
    }

    GAME_ACCOUNTS {
        uuid id PK
        string lagoslife_username UK
        enum account_role "MAIN_TREASURY | RESERVE"
        numeric target_reserve_amount "70000000000000 for reserves"
        numeric last_known_balance
        numeric reserved_for_orders
        enum health_status "ACTIVE | COOLDOWN | SESSION_EXPIRED | LOW_BALANCE | DISABLED"
        text encrypted_session_bundle
        timestamp last_synced_at
    }

    DISBURSEMENT_JOBS {
        uuid id PK
        uuid order_id FK
        numeric total_amount
        numeric delivered_amount
        enum status "PENDING | RUNNING | PAUSED | PARTIAL | COMPLETED | FAILED"
        int total_chunks
        int completed_chunks
        timestamp started_at
        timestamp completed_at
    }

    DISBURSEMENT_CHUNKS {
        uuid id PK
        uuid job_id FK
        uuid source_account_id FK
        string recipient_username
        numeric amount "max 100,000,000,000"
        string idempotency_key UK
        enum status "PENDING | IN_FLIGHT | SUCCEEDED | FAILED_RETRYABLE | FAILED_TERMINAL"
        int attempt_count
        int http_status
        string error_message
        timestamp executed_at
    }

    INVENTORY_LEDGER {
        uuid id PK
        uuid game_account_id FK
        uuid order_id FK "nullable"
        enum entry_type "TREASURY_SYNC | TREASURY_TO_RESERVE | ORDER_RESERVE | ORDER_RELEASE | DISBURSEMENT_DEBIT | MANUAL_ADJUSTMENT"
        numeric delta_amount
        numeric balance_after
        uuid created_by FK
        timestamp created_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_user_id FK
        string action_type
        string target_entity
        uuid target_id
        jsonb before_state
        jsonb after_state
        string reason
        string ip_address
        timestamp created_at
    }
```

### Core Schema Guarantees
1. **No Unconfigured Category B Invention:** `COMMISSION_RULES` allows `partner_share_bps` / `owner_share_bps` for `CATEGORY_B_BIGOLA` to remain unconfigured (`PENDING_RULE` in `COMMISSION_RECORDS`) until Big Ola explicitly sets and activates a rule.
2. **Idempotent & Safe Chunking:** Every `DISBURSEMENT_CHUNKS` row carries a unique deterministic `idempotency_key` (e.g., `ord_<orderId>_chk_<seq>`). **Important:** Sending an `idempotency-key` header alone does not guarantee duplicate prevention unless LagosLife's API explicitly honours it. If a request times out or the worker crashes in `IN_FLIGHT` state, the chunk transitions to `AMBIGUOUS_MANUAL_REVIEW` unless authoritative transaction/balance evidence confirms whether it succeeded — it is **never** blindly retried.
3. **Immutable Audit Trail:** Attribution overrides, manual payment approvals/rejections, commission rule changes, and inventory adjustments all write append-only rows to `AUDIT_LOGS`.

---

## 4. API Structure

RESTful JSON API under `/api/v1`, grouped by domain and guarded by RBAC middleware:

### Public & Auth
- `POST /api/v1/auth/register` — Customer registration (captures optional `ref` code/link token).
- `POST /api/v1/auth/login` & `POST /api/v1/auth/logout` & `POST /api/v1/auth/mfa/verify`
- `GET /api/v1/catalog/packages` — Public currency packages, current availability status, and estimated delivery windows.
- `GET /api/v1/referrals/validate/:code` — Validates a partner referral code before/during signup.

### Customer Portal (`/api/v1/customer/*`)
- `POST /api/v1/customer/orders` — Creates an order, locks pricing snapshot, reserves inventory, returns Big Ola's designated bank account details + unique payment reference code.
- `GET /api/v1/customer/orders` & `GET /api/v1/customer/orders/:id`
- `POST /api/v1/customer/orders/:id/payment-proof` — Uploads transfer screenshot/receipt + sender name + bank reference.
- `GET /api/v1/customer/orders/:id/events` — SSE stream for real-time verification & chunk-by-chunk delivery progress.

### Partner Portal (`/api/v1/partner/*`)
- `GET /api/v1/partner/dashboard` — Attributed customer count, conversion metrics, Category A 50/50 earnings, Category B status (`Pending Agreement` or configured rate), payout history.
- `GET /api/v1/partner/referrals` — Referral link/QR/code management.
- `GET /api/v1/partner/customers` — List of permanently attributed customers (masked PII where appropriate).
- `POST /api/v1/partner/customers/offline` — Registers an offline/WhatsApp customer with permanent attribution (enters audit log; subject to duplicate/conflict checks).
- `GET /api/v1/partner/commissions` — Order-by-order commission breakdown.

### Owner Dashboard (`/api/v1/owner/*`)
- `GET /api/v1/owner/overview` — Gross sales, Category A vs Category B split, treasury + 4 reserve balances, queue depth, active alerts.
- `GET /api/v1/owner/payments/pending` — Verification queue with proof images and optional bank CSV/statement matcher.
- `POST /api/v1/owner/payments/:proofId/approve` & `POST /api/v1/owner/payments/:proofId/reject`
- `GET /api/v1/owner/accounts` — Main treasury (`bigola2823`) + 4 reserve accounts health, live `/api/save` sync, session cookie/2FA refresh.
- `POST /api/v1/owner/accounts/:id/fund-from-treasury` — Triggers or records top-up from Main Treasury to bring reserve accounts back toward 70T target.
- `POST /api/v1/owner/orders/:id/disburse/pause|resume|retry-failed` — Operational controls for partial or stalled orders.
- `GET/PUT /api/v1/owner/settings/pricing` & `GET/PUT /api/v1/owner/settings/commission-rules` — Configure pricing tiers and Category B commission percentage (with effective timestamp & audit log).
- `POST /api/v1/owner/customers/:id/attribution` — Audited dispute resolution / reassignment with mandatory reason.

---

## 5. User Role & Permission Matrix

| Capability | Customer | Partner | Ops Admin *(Optional)* | Owner (Big Ola) |
| :--- | :---: | :---: | :---: | :---: |
| Browse packages & availability | ✅ | ✅ | ✅ | ✅ |
| Place orders & upload payment proof | ✅ (Own) | ❌ *(Must use customer account)* | ❌ | ❌ |
| View own order & chunk progress | ✅ | ❌ | ✅ | ✅ |
| View referral link & attributed customers | ❌ | ✅ (Own) | ✅ | ✅ (All) |
| Register offline customer attribution | ❌ | ✅ (Own, audited) | ✅ | ✅ |
| View Category A & B commission ledgers | ❌ | ✅ (Own) | ✅ (Read) | ✅ (All) |
| Approve / reject bank transfer proofs | ❌ | ❌ | ✅ *(If delegated)* | ✅ |
| Manage treasury & 4 reserve accounts | ❌ | ❌ | ❌ | ✅ |
| Trigger treasury-to-reserve funding | ❌ | ❌ | ❌ | ✅ |
| Pause / retry / cancel disbursements | ❌ | ❌ | ✅ *(If delegated)* | ✅ |
| Configure pricing & Category B commission | ❌ | ❌ | ❌ | ✅ |
| Override referral attribution (with audit) | ❌ | ❌ | ❌ | ✅ |
| Mark partner settlements as paid | ❌ | ❌ | ❌ | ✅ |

---

## 6. Customer Journey

1. **Discovery & Referral Capture:** Customer lands on the marketplace directly or via `?ref=PARTNERCODE`. The referral token is stored in an HTTP-only signed cookie and persisted on registration.
2. **Registration / Login:** Customer creates an account (email/phone + password) and sets their default **LagosLife recipient username**.
3. **Order Creation & Delivery Slot Selection:**
   - Customer selects a currency amount or package, confirms their LagosLife recipient username, and sees live **estimated delivery time** calculated from current reserve inventory and queue depth.
   - Order is created as `AWAITING_PAYMENT` with a **unique short payment reference** (e.g., `BGO-8492`) and a **payment expiry timer** (e.g., 30 minutes) to prevent stale inventory holds.
4. **Direct Bank Transfer:** Platform displays Big Ola's designated bank account details, exact ₦ amount, and instructions to include the reference code.
5. **Proof Submission:** Customer uploads transfer receipt / screenshot + sender account name + bank reference → status moves to `PROOF_SUBMITTED`.
6. **Verification & Live Fulfilment:** Once Big Ola approves payment (`PAYMENT_VERIFIED`), the order enters the disbursement queue (`QUEUED` → `DISBURSING`). Customer watches live progress (`e.g., 4 / 10 chunks delivered — 400B / 1T`) via SSE until `COMPLETED`.

---

## 7. Partner Journey

1. **Onboarding:** Owner creates/approves Partner account and assigns a unique `referral_code` and `referral_url`.
2. **Customer Acquisition:** Partner shares referral link or registers offline/WhatsApp customers via the Partner Portal.
3. **Automatic Attribution:** Every future order placed by an attributed customer automatically tags `partner_id` and `CATEGORY_A_PARTNER` without requiring the customer to re-enter any code.
4. **Earnings Visibility:**
   - For **Category A** orders: As soon as payment is verified, Partner sees their exact **50% gross entitlement** accrued in real time.
   - For **Category B** orders (if ever linked or viewed in aggregate): Separated clearly and marked as `Pending Commercial Agreement` until Owner configures a Category B rate.
5. **Settlement Tracking:** Partner views accrued vs. settled balances and payout receipts recorded by Big Ola.

---

## 8. Owner Journey (Big Ola)

1. **Morning / Operational Check:** Logs into the private Owner Dashboard (protected by 2FA). Checks:
   - Main Treasury (`bigola2823`) balance + 4 Reserve Accounts health (against the 70T per-account target).
   - Pending bank transfer proofs awaiting verification.
2. **Payment Verification:** Reviews customer receipt + sender name + reference against his bank app / optional uploaded bank CSV statement, then clicks **Approve** (triggers disbursement + commission accrual) or **Reject** (releases reserved inventory + notifies customer with reason).
3. **Reserve Replenishment:** When reserve accounts dip below threshold (e.g., < 20T), Owner triggers/schedules a **Treasury-to-Reserve** transfer job inside the dashboard to top accounts back up toward 70T.
4. **Pricing & Commercial Control:** Updates retail pricing/packages, sets Category B commission percentage once negotiated, and settles partner payouts with recorded references.

---

## 9. Payment Workflow (Direct Bank Transfer — No Paystack/Flutterwave Initially)

```mermaid
stateDiagram-v2
    [*] --> AWAITING_PAYMENT: Order Created & Inventory Reserved
    AWAITING_PAYMENT --> EXPIRED: Payment Window Timeout (Releases Inventory)
    AWAITING_PAYMENT --> PROOF_SUBMITTED: Customer Uploads Receipt + Bank Ref
    PROOF_SUBMITTED --> PAYMENT_VERIFIED: Owner Approves (Locks Immutable Financial Split)
    PROOF_SUBMITTED --> AWAITING_PAYMENT: Owner Rejects Proof (Allows Re-upload)
    PROOF_SUBMITTED --> CANCELLED: Owner Cancels Fraud/Invalid Order (Releases Inventory)
    PAYMENT_VERIFIED --> QUEUED: Disbursement Job Enqueued
```

### Controls Built Into Direct Bank Transfer Verification
- **Unique Payment Reference:** Every order generates a short, collision-free reference (`BGO-XXXX`) so Big Ola can match incoming transfers quickly.
- **Duplicate Proof Prevention:** `bank_reference` + `claimed_amount_kobo` + `sender_account_name` are indexed and flagged if already used on another order.
- **Optional Bank Statement CSV Matcher:** Big Ola can optionally upload a bank CSV export; the system suggests high-confidence matches by amount + reference, while still requiring explicit human confirmation (never inventing an unverified bank API).

---

## 10. Referral Attribution Workflow

- **First-Valid Permanent Attribution:** When a customer registers via `?ref=CODE` or enters a valid code at signup, `customers.attributed_partner_id` is permanently bound to that partner and `category` is set to `CATEGORY_A_PARTNER`.
- **Direct / Unreferred Customers:** Customers registering without a referral code (or imported from Big Ola's existing client list) are tagged `CATEGORY_B_BIGOLA` with `attributed_partner_id = NULL`.
- **Offline / WhatsApp Registration:** Partners or the Owner can pre-register offline customers using phone/email/LagosLife username. If the identifier already exists under another attribution, the system blocks silent overwrite and routes it to an **Attribution Conflict / Dispute Queue** for Owner resolution.
- **Immutable Audit Log:** Any manual attribution override requires a mandatory reason and writes `before_state` / `after_state` to `AUDIT_LOGS`.

---

## 11. Commission Calculation Workflow

The platform strictly separates **Category A** and **Category B**:

1. **Category A — Platform Partner's Customers (50/50 Gross Split):**
   - Triggered atomically when an order reaches `PAYMENT_VERIFIED`.
   - Formula on `gross_fiat_kobo`:
     - `partner_entitlement_kobo = floor(gross_fiat_kobo / 2)`
     - `owner_entitlement_kobo = gross_fiat_kobo - partner_entitlement_kobo` *(ensures odd kobo sums never lose 1 kobo)*.
   - Based purely on **actual customer payment** (no currency acquisition cost deduction).
2. **Category B — Big Ola's Customers (Configurable, Not Hardcoded):**
   - While no Category B rate is configured in `COMMISSION_RULES`, orders record `settlement_status = 'PENDING_RULE'` with `partner_entitlement_kobo = NULL` and `owner_entitlement_kobo = NULL`.
   - **Zero invented percentages.** Once Big Ola configures and activates a Category B rule (with an `effective_from` timestamp), new Category B orders calculate splits using that rule; historical unconfigured orders remain untouched unless explicitly recalculated by Owner action.
3. **Refund / Cancellation Reversal:** If a verified order is refunded before/after partial delivery, a compensating negative `COMMISSION_RECORDS` / ledger entry reverses the proportional or full entitlement.

---

## 12. Account Funding Workflow (1 Main Treasury + 4 Reserve Accounts)

- **Main Treasury (`bigola2823`):** Holds the bulk supply. **Never** used directly for customer-facing high-frequency checkout unless explicitly authorized by the Owner as an emergency fallback, minimizing session/operational exposure on the primary account.
- **4 Reserve Accounts (Target: 70T each = 280T initial active pool, expandable):**
  - Used for all customer order disbursements.
  - Each reserve account tracks:
    - `last_known_balance` (synced from LagosLife `GET /api/save`)
    - `target_reserve_amount` (`70,000,000,000,000` default)
    - `reserved_for_orders` (sum of `PAYMENT_VERIFIED` / `QUEUED` / `DISBURSING` remaining amounts)
    - `available_to_sell = last_known_balance - reserved_for_orders`
- **Replenishment Flow:**
  1. Dashboard flags any reserve account below its configured low-water mark (e.g., `< 25T` or `< 35%` of 70T).
  2. Owner initiates a **Treasury Top-Up** (`MAIN_TREASURY` → `RESERVE_i` for `70T - current_balance`).
  3. The Disbursement Engine executes the top-up in `100B` chunks using the Main Treasury's `30.5s` cooldown gate, logging each chunk as `TREASURY_TO_RESERVE` in `INVENTORY_LEDGER`.

---

## 13. Inventory Management Workflow

To guarantee the platform **never oversells** or double-counts currency:

```
Total Active Reserve Pool = Σ (Reserve Account Live Balance)
Committed / Reserved      = Σ (Unexpired AWAITING_PAYMENT + PROOF_SUBMITTED + PAYMENT_VERIFIED + QUEUED + DISBURSING remaining)
Sellable Inventory        = Total Active Reserve Pool - Committed / Reserved
```

- **Reservation at Checkout:** Creating an order executes a PostgreSQL transaction (`SERIALIZABLE` / `SELECT ... FOR UPDATE`) verifying `Sellable Inventory >= requested_amount`, then inserts an `ORDER_RESERVE` ledger entry.
- **Automatic Expiry Release:** A scheduled sweeper expires unpaid `AWAITING_PAYMENT` orders after the payment window closes and writes an `ORDER_RELEASE` entry, returning inventory to `Sellable Inventory`.
- **Reconciliation:** A periodic sync job polls `GET /api/save` on all 5 accounts and flags any unexpected external balance drop (e.g., manual in-game spend outside the platform) so Big Ola is alerted immediately.

---

## 14. Order Fulfilment Workflow

```mermaid
flowchart LR
    V["PAYMENT_VERIFIED"] --> Q["QUEUED<br/>(Chunks Planned)"]
    Q --> D["DISBURSING<br/>(Parallel Across Reserves)"]
    D -->|All Chunks Succeeded| C["COMPLETED"]
    D -->|Some Chunks Failed / Account Down| P["PARTIALLY_FULFILLED"]
    P -->|Owner Reassigns / Retries Remaining| D
    P -->|Owner Refunds Undelivered Portion| R["REFUNDED (Partial)"]
```

- **Chunk Planning:** An order for `1.25T` is decomposed into deterministic chunks (`12 × 100B` + `1 × 50B` = 13 chunks) assigned round-robin across healthy Reserve Accounts with sufficient balance.
- **Restart Recovery:** Because `DISBURSEMENT_CHUNKS` states (`PENDING`, `IN_FLIGHT`, `SUCCEEDED`, `FAILED_RETRYABLE`, `AMBIGUOUS_MANUAL_REVIEW`) are persisted in PostgreSQL, a worker crash or server restart automatically resumes untouched `PENDING` chunks. Any chunk left `IN_FLIGHT` after a timeout or crash is **never blindly resent**; the worker attempts authoritative reconciliation (e.g., checking LagosLife transaction/balance state if available), and if the outcome cannot be safely established, pauses the chunk in `AMBIGUOUS_MANUAL_REVIEW` for Owner inspection.
- **Partial Fulfilment Handling:** If 8 of 13 chunks succeed and a reserve account hits `SESSION_EXPIRED` or `LOW_BALANCE`, the remaining 5 chunks are automatically re-routed to other healthy reserve accounts; if none are available, the order transitions to `PARTIALLY_FULFILLED` with exact `delivered_amount` (`800B`) vs `remaining_amount` (`450B`) visible to both Customer and Owner.

---

## 15. Disbursement Architecture & Evaluation of Existing `moneysender`

### Evaluation of Existing `moneysender` (`server.js` + `pipeline_*.js`)
Based on direct inspection of `c:\Users\HomePC\Documents\moneysender\server.js` and `pipeline_blaq_scheduled_queue.js`:

| Aspect | What `moneysender` Has | Critical Gaps / Why NOT to Reuse `server.js` As-Is |
| :--- | :--- | :--- |
| **LagosLife API Protocol** | Proven `GET /api/save` (`{ ok, money, name, full }`), `POST /api/send` (`{ to, amount, pin?, code?, twoStep? }`), `POST /api/auth/login` + 2FA flow. | Coupled inside a 4,680-line monolith alongside unrelated Gist/VBook/VGram social routes. |
| **Rate-Limit Gate** | `MAX_TRANSFER_CHUNK = 100_000_000_000` (100B) and `SEND_COOLDOWN_MS = 30500` (30.5s per-account rolling gate + `429` backoff). | `server.js` passes `null` for `idempotency-key` in its worker loops (only `pipeline_blaq_scheduled_queue.js` passes a real `idempotency-key`). |
| **Concurrency & Locking** | Supports parallel independent accounts in theory. | **No per-account FIFO mutex** across concurrent jobs — two jobs targeting the same sender account can collide on the 30s gate. |
| **Persistence & Recovery** | Flat JSON files (`jobs.json`, `ledger.json`). | Non-atomic `fs.writeFileSync` in `server.js` risks corruption; `RUNNING` jobs are **not** auto-resumed on boot. |

### Recommended Decision: **Clean-Room Isolated Disbursement Worker (Option 3)**
- **Do not** run the new marketplace on top of `moneysender/server.js` or share `jobs.json`.
- **Do** build a clean TypeScript **Disbursement Worker** that preserves the exact proven LagosLife integration mechanics (`100B` max chunk, `30,500ms` per-account precision cooldown, `GET /api/save`, `POST /api/send`, and 2FA-aware session refresh), backed by **PostgreSQL + Redis/BullMQ** with a **strict per-account distributed FIFO mutex**.
- **Critical Retry & Idempotency Rule:** Before enabling automated retries, verify whether LagosLife's `POST /api/send` actually honours `idempotency-key`. Regardless, any request that times out or crashes while `IN_FLIGHT` must **not** be blindly retried — it must reconcile against authoritative transaction data or pause in `AMBIGUOUS_MANUAL_REVIEW` for manual verification.

### Operational Throughput Math (for Delivery Window Booking)
- **Per Reserve Account:** `100B` every `30.5s` ≈ `1.967 tx/min` ≈ `196.7B/min` (`~11.8T/hour`).
- **4 Reserve Accounts in Parallel:** `~7.87 tx/min` ≈ **`787B/min`** (`~47.2T/hour`).
- The booking estimator uses `current_queued_chunks × 30.5s / active_reserve_accounts` + safety buffer to quote realistic delivery ETAs to customers.

---

## 16. Design Direction & Component System

### Brand & Visual Direction
- **Aesthetic:** High-trust **Premium Fintech & Digital Commerce** (clean, sharp typography, high contrast, generous spacing, zero "gambling/arcade clutter").
- **Three Distinct Surfaces:**
  1. **Customer Marketplace:** Light/clean flagship storefront with optional dark mode, trust badges, transparent live stock indicator, step-by-step bank transfer checkout, and real-time chunk-delivery progress bar.
  2. **Owner Dashboard:** High-density, precision operational console (dark-slate sidebar + crisp data cards) for rapid proof verification, 5-account balance gauges (1 Treasury + 4 Reserves @ 70T target), and live queue controls.
  3. **Partner Dashboard:** Clean analytics view featuring one-click referral link/QR copy, attributed customer table, and separated Category A (50/50) vs. Category B earnings cards.
- **Mobile-First Responsive:** Built for Nigerian mobile browsers first (thumb-friendly upload flows, fast receipt compression, WhatsApp-friendly referral links).

---

## 17. Development Roadmap (Phases 1–9)

| Phase | Scope | Exit Criteria |
| :--- | :--- | :--- |
| **Phase 1 *(Current)*** | Technical Proposal, schema/API design, commercial & dependency sign-off. | User approves proposal & resolves open items. |
| **Phase 2** | Repo scaffold, PostgreSQL + Prisma/Drizzle schema, Redis/BullMQ setup, Auth + RBAC + Audit Log foundation. | Migrations run cleanly; RBAC & 2FA login tested. |
| **Phase 3** | Referral Attribution Engine (links, codes, offline registration, conflict queue) + Partner Dashboard. | Permanent attribution & Category A/B separation verified. |
| **Phase 4** | Customer Marketplace (catalog, delivery ETA estimator, checkout, inventory reservation, bank proof upload). | End-to-end order creation + expiry release tested. |
| **Phase 5** | Owner Dashboard (payment verification queue, optional CSV matcher, pricing & Category B rule config). | Payment approval triggers atomic commission split. |
| **Phase 6** | Isolated Disbursement Worker (LagosLife adapter, 100B chunker, 30.5s per-account mutex, idempotency, SSE progress). | Multi-account parallel sending + crash recovery tested. |
| **Phase 7** | Treasury & 4-Reserve Inventory Engine (70T target monitoring, treasury-to-reserve top-ups, reconciliation). | Live balance sync & zero oversell verified under load. |
| **Phase 8** | Security hardening, end-to-end QA, dry-run staging simulation with small test amounts. | Zero critical/high security findings; reconciliation 100%. |
| **Phase 9** | Production deployment for `bigola2823`, DNS/SSL, monitoring/alerts, operator handover. | Live production launch. |

---

## 18. Security & Risk Assessment + Missing Information & Dependencies

### Security & Operational Risks
1. **LagosLife Session & 2FA Expiry:** If a reserve account's session expires mid-order, disbursement stalls. *Mitigation:* Encrypted session storage (AES-256-GCM), proactive `/api/save` heartbeat, instant Owner alert, and automatic re-routing of remaining chunks to healthy reserve accounts.
2. **Fake / Duplicate Bank Transfer Proofs:** Customers submitting edited screenshots or reusing old bank references. *Mitigation:* Reference/amount uniqueness checks, mandatory Owner approval before any chunk is queued, and optional bank CSV cross-check.
3. **Overselling During Concurrent Checkouts:** *Mitigation:* Pessimistic PostgreSQL row locking on inventory reservation + automatic expiry of unpaid orders.
4. **In-Game Platform Rules / Rate Limits:** *Mitigation:* Never attempt to bypass LagosLife's `100B` cap or `30s` cooldown; enforce `30.5s` + `429` exponential backoff strictly.
5. **Credential Exposure:** *Mitigation:* Never store plaintext passwords, PINs, or cookies in logs, responses, or `.env`-committed files; separate Owner 2FA from LagosLife account credentials.

### Explicit List of Missing Information & Dependencies (Remaining After Phase 2)
1. **Regular Customer Pricing & Packages:** Bulk pricing is confirmed (`₦1,000 per 1T`, minimum bulk purchase `10T`, Owner-configurable). Regular customer pricing, retail package tiers, and maximum order limits remain to be finalized.
2. **Category B Commission Rate:** Percentage (or fixed fee) for Big Ola's own customers remains unagreed — `COMMISSION_RULES` keeps Category B in `PENDING_RULE` until configured.
3. **Bank Account & Statement Format:** Designated Nigerian bank account details to display at checkout, final unpaid-order expiry duration, and whether Big Ola's bank exports CSV/Excel statements for optional semi-automated matching.
4. **LagosLife API Idempotency Verification & Reserve Credentials:** Verify whether LagosLife's `POST /api/send` honours `idempotency-key` before Phase 6 automated disbursement, and securely configure the 4 Reserve Account usernames/sessions at deployment time.
5. **Hosting & Infrastructure Preference:** Preferred deployment target (e.g., Railway / Render / Fly.io / VPS + Managed PostgreSQL + Redis + Cloudflare R2) and custom domain name.
6. **Partner Settlement Policy:** Minimum payout threshold and payout frequency (e.g., daily, weekly, or per-order) for Category A 50/50 partner entitlements.

