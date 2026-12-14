# Money Sender System — Technical Knowledge Documentation

> **Document Purpose:** Technical reference for understanding the existing **LagosLife Money Sender** architecture, multi-account capabilities, rate-limit mechanics, persistence model, and operational limits prior to designing a larger multi-account disbursement system.  
> **Scope:** Focused specifically on the money-sending and disbursement subsystem (`server.js`, `private_admin/`, `public/`, `data/`, and standalone `pipeline_*.js` scripts).  
> **Security Note:** All credentials, session cookies, passcodes, and tokens are omitted.

---

## Legend: Capability Status Labels
Throughout this document, capabilities are labeled as:
- **[Implemented]** — Production code exists and executes end-to-end.
- **[Partially Implemented]** — Core primitives or isolated endpoints exist, but lack full automation, UI wiring, or persistence.
- **[Proposed / Missing]** — Does not currently exist; would require new development.

---

## 1. System Overview

### What It Is
The **Money Sender System** (`lagoslife-automation-suite`, `v2.0.0` in `package.json`) is a Node.js/Express application and set of standalone pipeline scripts that automate in-game Naira (`₦`) transfers on **LagosLife** (`https://lagoslife.app` / `lagoslife.eliysites.com`). Because LagosLife enforces a per-transaction cap (`₦100,000,000,000`) and a per-account rolling cooldown (`30,000 ms`), the system automatically chunks large transfers, schedules disbursements, manages bulk recipient lists, and tracks execution in a local ledger.

### Target Platform
- **Platform:** LagosLife web game (`https://lagoslife.app`)
- **Primary Upstream APIs Used by Money Sender:**
  - `POST https://lagoslife.app/api/send` — Execute a `₦` transfer.
  - `GET https://lagoslife.app/api/save` — Retrieve live account balance (`game.money` / `snap.cash` / `cash`) and character name.
  - `GET https://lagoslife.app/api/auth/me` — Verify authenticated user identity (`id`, `username`, `name`).
  - `POST https://lagoslife.app/api/auth/login` & `POST https://lagoslife.app/api/auth/2fa` — Client-portal credential login and Two-Step verification.
  - `GET https://lagoslife.app/api/messages` & `GET https://lagoslife.app/api/gist?search=...` — Used by `resolveTargetIdAsync()` for resolving `@username` inputs to 20-character player IDs.

### Technology Stack
- **Runtime & Language:** Node.js (ESM `"type": "module"` in `package.json`), JavaScript (`.js` / `.cjs`).
- **Backend Framework:** Express `^5.3.0`, `cors` `^2.8.6`, built-in `node:fs/promises`, `node:crypto`, and native `fetch`.
- **Frontend:** Vanilla HTML/CSS/JavaScript served from `private_admin/` (Admin Hub) and `public/` (Client VIP Portal / Legacy Hub).
- **Storage:** Local JSON files (`data/accounts.json`, `data/jobs.json`, `data/ledger.json`) plus in-memory `Map` structures (`activeJobs`, `cachedBalances`, `accountLastSendTimes`, `clientSessions`).
- **Standalone Workers:** Independent Node.js scripts (`pipeline_blaq_to_18bb_50b.js`, `pipeline_blaq_to_82bf_200b.js`, `pipeline_blaq_to_c53f_300b.js`, `pipeline_blaq_scheduled_queue.js`).

### Main Components
1. **Admin Transfer Engine (`server.js`):** Authenticated control plane (`/admin`, `/master`, `/vault`) supporting single, multi-account split, and single-sender batch transfers, plus job pause/resume/stop/reschedule and ledger reporting.
2. **Client Self-Service Portal (`server.js` + `public/client.html`, `public/client.js`):** Ephemeral per-user portal (`/client`, `/vip`, `/portal`, `/sprayer`, `/spray`) where external users authenticate via LagosLife credentials/2FA or cookie import to run single, batch, or party-spray disbursements.
3. **Precision Millisecond Cooldown Engine (`server.js`):** Per-account rate-limit tracker (`SEND_COOLDOWN_MS = 30500`) preventing HTTP `429` bounce-backs.
4. **Background Scheduler (`checkScheduledQueue`):** Polls `data/jobs.json` and `clientSessions` every `5,000 ms` to launch `SCHEDULED` jobs when `scheduledTimestamp <= Date.now()`.
5. **Standalone Pipeline Scripts (`pipeline_*.js`):** Single-purpose CLI scripts with atomic `*.tmp` JSON state persistence (`balances_*.json`) and `idempotency-key` headers.

---

## 2. Account Management

### Admin Account Store (`data/accounts.json`) — **[Implemented]**
- Admin-managed sender accounts are stored in `data/accounts.json` as JSON objects containing fields such as `id`, `name`, `user`, `uid`, `cookie`, and optional `pin`.
- Accounts are loaded dynamically via `readJson(ACCOUNTS_FILE, [])`.
- **No self-service "Add Account" UI/API exists in `server.js` [Missing]:** New admin sender accounts must be added manually to `data/accounts.json`, though an existing account's session cookie can be updated via `POST /api/accounts/update-cookie`.

### Client Portal Accounts (`clientSessions`) — **[Implemented]**
- External users authenticate via:
  - `POST /api/client/login` -> proxies to `https://lagoslife.app/api/auth/login` (supports 2FA challenges via `pendingTwoFactorChallenges` + `POST /api/client/2fa` and `POST /api/client/2fa/resend`).
  - `POST /api/client/import-cookie` -> validates a pasted session cookie against `/api/auth/me` and `/api/save`.
- Client sessions receive an ephemeral bearer token (`vip_<uuid>`) stored **only in memory** (`clientSessions` `Map`), so they do not survive server restarts.

### Independent Sessions & Account Switching — **[Implemented]**
- Every account in `data/accounts.json` and `clientSessions` carries its own independent LagosLife cookie string (`ll_dev`, `ll_vid`, `ll_session`, `ll_pass`).
- Cooldowns are tracked **per account** via `getAccountCooldownKey(cookie)` (extracting `user_<username>` or `id_<uid>` from the `ll_pass` cookie payload, falling back to `ll_session` prefix).
- Switching sender accounts in the Admin Hub simply passes a different `accountId` in the transfer payload.

### Balance Retrieval & Expired Session Handling — **[Implemented]**
- `GET /api/accounts` refreshes balances via `fetchAccountData(cookie)` (`GET https://lagoslife.app/api/save`) using a **30-second cache** (`cachedBalances`, TTL `30000 ms`) and a concurrent worker pool of `CONCURRENCY = 15`.
- Live status per account is classified as:
  - `ACTIVE` (`res.ok`)
  - `EXPIRED` (`status === 401`)
  - `ERROR` (other HTTP/network errors)
- When a session expires (`401`), the Admin UI can update the cookie via `POST /api/accounts/update-cookie` (which clears `cachedBalances` for that `accountId`). There is **no automatic re-login/cookie refresh** for `data/accounts.json` accounts **[Missing]**.

---

## 3. Money-Sending Mechanism

### End-to-End Transfer Flow (`server.js`)

```mermaid
sequenceDiagram
    participant UI as Admin / Client UI
    participant API as Express Server (server.js)
    participant Gate as Precision Cooldown Gate
    participant LL as LagosLife (/api/send)
    participant Disk as jobs.json & ledger.json

    UI->>API: POST /api/transfers/send (or /split, /batch)
    API->>LL: resolveTargetIdAsync(to, cookie)
    LL-->>API: { id, username, name }
    API->>Disk: Persist job (RUNNING or SCHEDULED) + initial ledger entry
    API-->>UI: 200 OK { success: true, job }
    loop While remaining > 0 and not cancelled
        API->>Gate: waitForPrecisionCooldown(cookie, workerState)
        Gate-->>API: 30,500ms elapsed since last account send
        API->>LL: sendMoney(cookie, targetId, sendAmount, idempotencyKey, twoStepCode, pin)
        alt HTTP 200 OK
            LL-->>API: Success
            API->>Gate: recordSuccessfulSend(cookie)
            API->>Disk: Decrement remaining, append log, update ledger
        else HTTP 429 Rate Limited
            LL-->>API: 429 { retryIn / wait / error }
            API->>Gate: recordRateLimitHit(cookie, data)
            API->>Gate: waitInterval(retryWait, workerState)
        else HTTP 400 / 404 / Network Error
            LL-->>API: Error
            API->>Disk: Mark FAILED on insufficient funds/404, else retry after 5-6s
        end
    end
```

### Step-by-Step Mechanics
1. **Initiation:**
   - Admin endpoints: `POST /api/transfers/send`, `POST /api/transfers/split`, `POST /api/transfers/batch` (protected by `requireAdminAuth`).
   - Client endpoints: `POST /api/client/send`, `POST /api/client/batch`, `POST /api/client/spray` (protected by `x-client-token`).
2. **Recipient Identification (`resolveTargetIdAsync`):**
   - Accepts a 20-char hex ID directly, checks the built-in `USERNAME_MAP`, or queries LagosLife endpoints (`/api/gist?search=...`, `/api/messages`, etc.) using the sender's cookie to resolve `@username` → `{ id, username, name }`.
3. **Amount Parsing (`parseAmount`):**
   - Supports suffixes (`k` = `1e3`, `m` = `1e6`, `b` = `1e9`, `t` = `1e12`, `q` = `1e15`), comma-formatted numbers, and `₦` prefixes.
   - Bulk lines are parsed by `parseBulkRecipientEntries(rawList, defaultAmountPerUser)`, which supports per-recipient overrides like `@username 50b` or `username: 200B`.
4. **Execution (`sendMoney`):**
   - **Pure HTTP API** (`fetch("https://lagoslife.app/api/send", { method: "POST", ... })`) — **no browser automation** is used for money transfers (`puppeteer-core` is in `package.json` but not used in `server.js` sending loops).
   - Payload: `{ to, amount }` plus optional `pin`, `code`, `twoStep`, and optional `idempotency-key` header.
5. **Verification & Error Handling:**
   - A chunk is treated as successful strictly on `r.status === 200`.
   - `429` triggers `recordRateLimitHit()` (parses `retryIn`/`wait`/`retryAfter`/`cooldown` or regex `(\d+)s`, adds `+500 ms` buffer, minimum `5,500 ms` fallback) and retries without advancing `count`.
   - `404` or `400` containing `"need"`, `"money"`, or `"balance"` (insufficient treasury) marks the job `FAILED` and halts the worker.
   - Other non-200 errors log the error and sleep `5,000–6,000 ms` before retrying (up to `4` attempts per recipient in `BATCH` workers; infinite loop until `remaining <= 0` or `cancelled` in `SINGLE`/`SPLIT` workers).

---

## 4. Sending Speed and Limits

| Parameter | Value / Behavior | Source Reference |
|---|---|---|
| **Max Amount per Transaction** | `₦100,000,000,000` (`100B`) | `MAX_TRANSFER_CHUNK = 100_000_000_000` (`server.js:15`) |
| **Min Amount** | `> 0` (any positive parsed integer/number) | `server.js:1144` |
| **Platform Cooldown** | `30,000 ms` (30s rolling window per sender account) | Comment at `server.js:71` |
| **Configured Sending Cadence** | `30,500 ms` (`30.5s`) per account (~`1.97` tx/min, ~`₦196.7B/min` per account at max chunk) | `SEND_COOLDOWN_MS = 30500` (`server.js:74`) |
| **Configurable Rate?** | Hardcoded `30500` in `server.js`; `DELAY = 30_500` in `pipeline_*.js` | `server.js:74`, `pipeline_blaq_scheduled_queue.js:4` |
| **Batching / Chunking** | Amounts `> 100B` are automatically split into `Math.ceil(total / 100B)` sequential chunks | `server.js:1145–1148` |
| **Exceeding Platform Limit** | Upstream rejects `> 100B` or `< 30s` cooldown (`429`); `server.js` prevents `> 100B` via `Math.min(totalNum, MAX_TRANSFER_CHUNK)` and prevents `429` via `waitForPrecisionCooldown` | `server.js:93–101` |

---

## 5. Multiple Account Sending

| Capability | Status | Implementation Details |
|---|---|---|
| **Multiple accounts sending simultaneously** | **[Implemented]** | Each account has its own cooldown key (`accountLastSendTimes` keyed by `user_<username>` / `id_<uid>`). Independent jobs for different `accountId`s run concurrently in the Node.js event loop. |
| **Coordinated multi-account split to 1 recipient** | **[Implemented]** | `POST /api/transfers/split` accepts `{ to, plans: [{ accountId, amount }], scheduledAt }` and spawns one independent `SPLIT` job + async worker per sender account in `plans`, all running in parallel. |
| **Independent account operation** | **[Implemented]** | Failure, pause, or `429` cooldown on Account A does not block Account B. |
| **Multiple concurrent jobs from the SAME account** | **[Partially Implemented / Unsafe]** | `waitForPrecisionCooldown` shares `accountLastSendTimes` per account, which avoids `429` collisions, **but** there is no mutex/queue lock between two concurrent jobs on the same `accountId` — both could read `elapsed >= 30500` simultaneously and race into a `429` or double-spend `jobs.json` writes. |
| **Central multi-account load balancer / auto-splitter** | **[Missing]** | `POST /api/transfers/split` requires the caller to manually specify exact `{ accountId, amount }` per leg; the backend does **not** automatically distribute a target total across accounts based on live balances. |
| **Multi-account -> Multi-recipient coordinator** | **[Missing]** | `BATCH` jobs (`POST /api/transfers/batch`) are bound to a **single** `accountId`. There is no built-in coordinator that shards a 500-recipient list across 10 sender accounts. |
| **Job-to-job concurrency persistence hazard** | **[Known Limitation]** | Concurrent workers read/modify/write the shared `data/jobs.json` and `data/ledger.json` arrays without file locking; parallel `SPLIT` legs finishing or logging at the exact same tick can overwrite each other's array mutations. |

---

## 6. Recipient and Disbursement Management

- **Recipient Selection & Import [Implemented]:**
  - Single recipients accept `@username`, display name (via `USERNAME_MAP`), or 20-char ID.
  - Bulk recipients (`POST /api/transfers/batch` & `/api/client/batch`) accept raw text or arrays parsed by `parseBulkRecipientEntries()`, supporting newline/comma separation, stripping bullet/list prefixes (`1. `, `- `), and parsing per-line custom amounts (e.g., `@alice 50b`).
- **Multiple Recipients & Variable Amounts [Implemented]:**
  - Supported in `BATCH` jobs (`recipientQueue` tracks `{ rawInput, targetAmount, remaining, sent, txCount, completed, resolvedId, resolvedUsername }` per recipient).
  - Executed **sequentially** one recipient at a time within a single `BATCH` job.
- **Transaction Queue & Scheduling [Implemented]:**
  - Both Admin (`SINGLE`, `SPLIT`, `BATCH`) and Client jobs support `scheduledAt` (ISO timestamp).
  - Scheduled jobs stay in `SCHEDULED` status until `checkScheduledQueue()` (5-second interval) triggers them, or until manually launched early via `POST /api/transfers/start-now` / `POST /api/client/start-now` or moved via `POST /api/transfers/reschedule`.
  - Standalone `pipeline_blaq_scheduled_queue.js` implements a hardcoded sequential `QUEUE` array with per-step state tracking.
- **Progress Tracking & Controls [Implemented]:**
  - Jobs track `total`, `remaining`, `txCount`, `totalTxs`, `status` (`SCHEDULED`, `RUNNING`, `PAUSED`, `COMPLETED`, `CANCELLED`, `FAILED`), and timestamped `logs[]`.
  - Live pause (`POST /api/transfers/pause`), resume (`POST /api/transfers/resume`), and cancel (`POST /api/transfers/stop`) are supported via `activeJobs` (`workerState.paused` / `workerState.cancelled`).

---

## 7. Transaction Tracking and Reporting

- **Job Persistence (`data/jobs.json`) [Implemented]:**
  - Admin jobs (`SINGLE`, `SPLIT`, `BATCH`) are persisted as a JSON array in `data/jobs.json` and updated after every chunk (`txCount`, `remaining`, `logs`).
  - Client portal jobs (`clientSessions`) live **in memory only** and are lost on server restart.
- **Ledger / Audit Log (`data/ledger.json`) [Implemented]:**
  - `recordLedgerEntry(entry)` upserts job-level audit records (`id`, `timestamp`, `timeStr`, `sender`, `recipient`, `targetId`, `amount`, `chunkSize`, `chunksCompleted`, `totalChunks`, `status`, `notes`).
  - `GET /api/admin/ledger` aggregates `totalVolume`, `completedCount`, `activeCount`, `failedCount`, and returns ledger entries.
- **Per-Chunk Transaction IDs [Missing in `server.js` / Implemented in `pipeline_*.js`]:**
  - `server.js` passes `null` as the `key` (`idempotency-key`) argument to `sendMoney(...)` (lines 834, 1221, 1364) and does not store upstream transaction receipts per chunk.
  - By contrast, standalone `pipeline_*.js` scripts generate deterministic `transactionId` strings (e.g., `blaq_18bb_tx_${txNumber}`) and pass them in the `idempotency-key` header, persisting progress in `balances_*.json` via atomic write-rename (`*.tmp`).
- **Automatic Balance Updates [Partially Implemented]:**
  - Balances are **not** recalculated locally after each chunk; instead, `GET /api/accounts` re-fetches `/api/save` whenever the 30-second cache expires.

---

## 8. Existing Interface

### Admin Hub (`private_admin/admin.html`, `private_admin/app.js`, `private_admin/login.html`)
Protected by passcode login (`POST /api/admin/login`, cookie/header token via `ADMIN_PASSCODE` env var).
- **Controls Available:**
  - Account selector & live balance cards (with "Update Cookie" modal).
  - **Single Transfer:** Recipient input, amount input (with quick chips), optional schedule time, Send button.
  - **Multi-Account Split:** Recipient input + per-account split allocation inputs (`POST /api/transfers/split`).
  - **Batch Distribution:** Multi-line recipient + custom amount textarea, default amount, schedule time (`POST /api/transfers/batch`).
  - **Live Job Monitor:** Polls `GET /api/transfers/active` and `GET /api/transfers/history`, showing progress bars, logs, Pause/Resume/Stop/Start-Now/Reschedule buttons, and Ledger tab.

### Client VIP Portal (`public/client.html`, `public/client.js`)
- Accessible at `/client`, `/vip`, `/portal`, `/sprayer`, `/spray`.
- Supports LagosLife login (+ 2FA prompt) or cookie import, single send, batch send, and **Party Spray** (`POST /api/client/spray`, `GET /api/client/detect-party`) to distribute funds to players in an active party.

### Legacy Public Hub (`public/index.html`, `public/app.js`)
- Legacy mobile controller polling `2,500 ms` with `x-admin-pin` header auth (`public/app.js` references `/api/auth/verify-pin`).

---

## 9. Technical Architecture

### Folder Structure
```text
moneysender/
├── server.js                         # Main Express server (4,680 lines): Admin & Client money sender + Gist Studio
├── package.json                      # Dependencies: express ^5.3.0, cors ^2.8.6, puppeteer-core ^25.14.0
├── data/
│   ├── accounts.json                 # Admin sender accounts (id, name, user, uid, cookie, optional pin)
│   ├── jobs.json                     # Persisted Admin transfer jobs (SINGLE, SPLIT, BATCH)
│   ├── ledger.json                   # Job-level audit ledger
│   └── recipients.json / ...         # Auxiliary recipient/fleet/shop data files
├── private_admin/                    # Admin UI (admin.html, app.js, login.html, style.css, lagosgist.html)
├── public/                           # Client VIP Portal & legacy assets (client.html, client.js, app.js, index.html)
├── pipeline_blaq_to_*.js             # Standalone single-account chunked sender scripts
└── pipeline_blaq_scheduled_queue.js  # Standalone ordered multi-recipient queue script
```

### Key Functions & Endpoints (`server.js`)
- **Core Engine:** `waitForPrecisionCooldown()`, `recordSuccessfulSend()`, `recordRateLimitHit()`, `waitInterval()`, `parseAmount()`, `parseBulkRecipientEntries()`, `resolveTargetIdAsync()`, `fetchAccountData()`, `sendMoney()`, `recordLedgerEntry()`, `reviveJobWorker()`, `checkScheduledQueue()`.
- **Admin Transfer APIs:** `GET /api/accounts`, `POST /api/accounts/update-cookie`, `GET /api/resolve-recipient`, `GET /api/transfers/active`, `GET /api/transfers/history`, `POST /api/transfers/send`, `POST /api/transfers/split`, `POST /api/transfers/batch`, `POST /api/transfers/start-now`, `POST /api/transfers/reschedule`, `POST /api/transfers/pause`, `POST /api/transfers/resume`, `POST /api/transfers/stop`, `GET /api/admin/ledger`.
- **Client Portal APIs:** `POST /api/client/login`, `POST /api/client/2fa`, `POST /api/client/import-cookie`, `GET /api/client/status`, `POST /api/client/send`, `POST /api/client/batch`, `POST /api/client/spray`, `POST /api/client/pause`, `POST /api/client/resume`, `POST /api/client/stop`.

---

## 10. Reliability and Safety

- **Partial Failure Handling:**
  - In `BATCH` jobs, if one recipient fails after 4 attempts (non-balance error), the worker logs a warning and skips to the next recipient without aborting the entire batch.
  - On `400` insufficient balance, the job transitions to `FAILED` immediately to avoid futile retries.
- **Duplicate Prevention:**
  - `server.js` **does not** pass an `idempotency-key` in `sendMoney()` (passes `null`), meaning a network drop after upstream execution could theoretically cause a retry if not guarded—only the standalone `pipeline_*.js` scripts pass `idempotency-key`.
  - Client portal `/api/client/send` blocks self-transfers (`resolvedTo === session.account.uid`).
- **Pre-Send Balance Check:**
  - `server.js` **does not** hard-block job creation when `cachedBalances` is lower than `totalNum` **[Missing]**; instead, it relies on upstream `400` insufficient-balance responses during execution.
- **Server Restart Recovery [Partially Implemented]:**
  - `jobs.json` persists Admin jobs, and `reviveJobWorker(job)` exists, **but** `server.js` does not automatically scan `jobs.json` for interrupted `RUNNING` jobs at startup (only `SCHEDULED` jobs are picked up by `checkScheduledQueue`).

---

## 11. Current Limitations

1. **No Multi-Account Load Balancing / Auto-Split:** Cannot automatically divide a `₦5T` payout across `N` funded accounts based on live balances.
2. **No Multi-Account × Multi-Recipient Sharding:** `BATCH` jobs run sequentially on 1 sender account (`~2` tx/min). A 200-recipient batch takes ~100+ minutes even if 10 funded accounts are idle.
3. **Shared JSON File Race Conditions:** Concurrent `SPLIT` workers and `recordLedgerEntry()` perform non-atomic read-modify-write cycles on `data/jobs.json` and `data/ledger.json` (no mutex/SQLite/DB).
4. **No Idempotency Keys in `server.js`:** `sendMoney()` receives `null` for `key`, risking duplicate sends on ambiguous network timeouts.
5. **No Automatic Startup Resume for Interrupted `RUNNING` Jobs:** Only `SCHEDULED` jobs auto-start via `checkScheduledQueue()`.
6. **No Same-Account Job Queue:** Launching two jobs on the same `accountId` causes concurrent workers to race on the 30.5s cooldown gate.
7. **In-Memory Client Sessions & No Auto Re-Auth:** Client sessions vanish on restart, and expired admin cookies (`401`) require manual cookie replacement.
8. **Single-Process Monolith:** Money sending shares a single Node.js process with Gist/VBook/VGram social automation routes (`server.js` is 4,680 lines).

---

## 12. Future Expansion Possibilities

To evolve this into a high-volume, multi-account disbursement platform, the following architectural upgrades would be required (**[Proposed]**):

1. **Transactional Database (SQLite / PostgreSQL):** Replace `jobs.json` and `ledger.json` with ACID tables (`accounts`, `disbursement_campaigns`, `disbursement_legs`, `transactions`) to eliminate concurrent write races and enable per-chunk receipt tracking.
2. **Per-Account Serial Queue + Global Worker Pool:** Give every sender account a dedicated FIFO queue protected by its 30.5s precision gate, allowing `N` accounts to run at full `~2 tx/min` throughput in parallel (`2N tx/min` aggregate) with zero same-account collisions.
3. **Smart Auto-Distributor & Sharding Planner:** Given a target total (or recipient list) and a pool of `ACTIVE` accounts, query live `/api/save` balances, reserve safety buffers, and automatically partition chunks across accounts to minimize wall-clock completion time.
4. **Deterministic Idempotency Keys & Startup Recovery:** Generate persistent per-chunk UUIDs (`idempotency-key`) stored before the HTTP call, and auto-resume `RUNNING` legs on process boot.
5. **Decoupled Worker Service & Real-Time Telemetry:** Separate the disbursement engine from social-bot routes in `server.js`, streaming per-account pipeline status, ETA, rate-limit state, and live balances over WebSockets/SSE to a unified multi-pipeline dashboard.

