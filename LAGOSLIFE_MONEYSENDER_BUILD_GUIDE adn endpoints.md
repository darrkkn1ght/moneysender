# LagosLife Personal MoneySender — Complete API & Build Guide

Everything needed to build your own standalone LagosLife MoneySender from scratch, with zero third-party trust required.

---

## 1. Core Rules & Limits

| Rule | Value | Notes |
| --- | --- | --- |
| **Base URL** | `https://lagoslife.app` | All endpoints are HTTPS JSON |
| **Max Transfer Per Request** | `100,000,000,000` (`₦100B`) | Split larger amounts into `₦100B` chunks |
| **Per-Account Cooldown** | **`30,500 ms` (`30.5 seconds`)** | Wait `30.5s` between every `/api/send` call per sender cookie |
| **Idempotency** | `idempotency-key` header | Unique per chunk (`${jobId}_${chunkIndex}`) so retries never double-send |

---

## 2. Required Headers

Every authenticated request to `lagoslife.app` should include:

```json
{
  "accept": "*/*",
  "content-type": "application/json",
  "origin": "https://lagoslife.app",
  "referer": "https://lagoslife.app/",
  "cookie": "ll_dev=...; ll_vid=...; ll_session=...; ll_pass=...",
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36"
}
```

---

## 3. Authentication Endpoints

### A. Login (`POST /api/auth/login`)
```json
POST https://lagoslife.app/api/auth/login
{
  "username": "your_username",
  "password": "your_password"
}
```
- **If no 2FA:** Returns `200 OK` and `Set-Cookie` headers (`ll_session`, `ll_pass`, etc.). Join the `name=value` parts with `"; "`.
- **If 2FA is enabled:** Returns `code: "two_factor"` (or `challenge`), `method` (`"app"` or `"email"`), `to` (masked email), plus interim `Set-Cookie` headers.

### B. Complete Login 2FA (`POST /api/auth/2fa`)
```json
POST https://lagoslife.app/api/auth/2fa
{
  "action": "login",
  "challenge": "<challenge_from_login>",
  "code": "123456"
}
```
- Include any interim `Set-Cookie` from `/api/auth/login` in the `Cookie` header.
- Merge the `Set-Cookie` headers returned by `/api/auth/2fa` into your final session cookie string.
- If `method === "email"` and you need another code, POST `{ "action": "resend", "challenge": "..." }` to `/api/auth/2fa`.

### C. Verify Identity (`GET /api/auth/me`)
```http
GET https://lagoslife.app/api/auth/me
Cookie: <session_cookie>
```
Returns `{ "user": { "id": "20-char-hex-id", "username": "...", "name": "..." } }`.  
*(Note: `/api/auth/me` does **not** return your wallet balance.)*

---

## 4. Load Wallet & Bank Balance (`GET /api/save`)

```http
GET https://lagoslife.app/api/save
Accept: application/json
Cookie: <session_cookie>
```
Relevant fields in the JSON response:
- **Wallet Balance:** `data.game.money` (number)
- **Bank Savings:** `data.game.bank.saved` (number)
- **Recent Ledger (last 500 entries):** `data.game.ledger`

> **Tip for Recipients:** Incoming player transfers (`srv.transfer`) settle into a recipient's wallet when *their own* LagosLife session calls `GET /api/save` (e.g. opening/refreshing `lagoslife.app`).

---

## 5. Resolve Recipient Username (`GET /api/players?q=...`)

`/api/send` expects the recipient's **20-character hex player ID** (e.g. `bc745837935d45efbf47`).

```http
GET https://lagoslife.app/api/players?q=recipient_username
Accept: application/json
Cookie: <session_cookie>
```
Find the exact match in `data.players` where `player.username.toLowerCase() === target.toLowerCase()` and use `player.id`.

---

## 6. Send Money Chunk (`POST /api/send`)

```http
POST https://lagoslife.app/api/send
Content-Type: application/json
Origin: https://lagoslife.app
Referer: https://lagoslife.app/
Cookie: <session_cookie>
idempotency-key: tx_1700000000_0
```
```json
{
  "to": "20_char_recipient_id",
  "amount": 100000000000,
  "pin": "1234"
}
```

### Handling Responses & Security Prompts
1. **`200 OK`:** Chunk delivered! Subtract `amount` from `remaining`, increment `chunkIndex`, and **wait `30,500 ms` (`30.5s`)** before sending the next chunk from the same account.
2. **Transaction PIN Required (`400`/`403` mentioning `pin` or `passcode`):** Prompt once for the 4-digit PIN and include `"pin": "1234"` in every chunk payload.
3. **Two-Step 2FA Elevation Required (error mentioning `two-step` / `2fa` / `verification` / `challenge`):**
   Elevate the session first:
   ```json
   POST https://lagoslife.app/api/auth/2fa
   {
     "action": "step",
     "code": "123456"
   }
   ```
   Merge any new `Set-Cookie` headers into your session cookie, then retry the chunk (with the **same** `idempotency-key`).
4. **Rate Limited (`429`):**
   Read `data.retryIn || data.wait || data.retryAfter || data.cooldown` (if `< 120`, multiply by `1000` for ms) or parse `"Xs"` from `data.error`, then sleep that duration (at least `30,500 ms` if unspecified) before retrying with the **same** `idempotency-key`.
5. **Network Timeout / `5xx`:**
   Before retrying, call `GET /api/save` to check if `game.money` already decreased — and always reuse the same `idempotency-key`.

---

## 7. Minimal Working Node.js Script (Single-File)

```js
const MAX_CHUNK = 100_000_000_000; // ₦100B
const COOLDOWN_MS = 30_500;        // 30.5 seconds
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sendAll({ cookie, targetUsername, totalAmount, pin }) {
  const headers = {
    accept: "*/*",
    "content-type": "application/json",
    origin: "https://lagoslife.app",
    referer: "https://lagoslife.app/",
    cookie,
    "user-agent": "Mozilla/5.0"
  };

  // 1. Resolve recipient ID
  const clean = targetUsername.replace(/^@/, "").toLowerCase();
  const pRes = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(clean)}`, { headers });
  const pData = await pRes.json();
  const target = (pData.players || []).find((p) => p.username?.toLowerCase() === clean);
  if (!target?.id) throw new Error(`Player @${clean} not found`);

  // 2. Chunked send loop with 30.5s cooldown
  let remaining = Math.floor(totalAmount);
  let chunkIndex = 0;
  const runId = `self_${Date.now()}`;

  while (remaining > 0) {
    const amount = Math.min(remaining, MAX_CHUNK);
    const idempotencyKey = `${runId}_${chunkIndex}`;

    const res = await fetch("https://lagoslife.app/api/send", {
      method: "POST",
      headers: { ...headers, "idempotency-key": idempotencyKey },
      body: JSON.stringify({ to: target.id, amount, ...(pin ? { pin } : {}) })
    });
    const data = await res.json().catch(() => ({}));

    if (res.status === 200) {
      remaining -= amount;
      chunkIndex++;
      console.log(`[${chunkIndex}] Sent ₦${amount.toLocaleString()} | Remaining: ₦${remaining.toLocaleString()}`);
      if (remaining > 0) await sleep(COOLDOWN_MS);
    } else if (res.status === 429) {
      const waitSec = Number(data.retryIn || data.wait || data.retryAfter || 31);
      const waitMs = waitSec < 120 ? waitSec * 1000 : waitSec;
      console.log(`Rate limited — waiting ${Math.ceil(waitMs / 1000)}s...`);
      await sleep(waitMs);
    } else {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
  }
  console.log("Done!");
}
```
Build me a personal, local-only LagosLife MoneySender web app (Node.js + Express backend + clean HTML/JS frontend) that runs on my own machine/server so my credentials and cookies stay 100% private.

### Exact LagosLife API Specification (`https://lagoslife.app`)
Use these exact endpoints, headers, and rules — do not invent or change endpoint paths:

1. **Required Headers on all LagosLife requests:**
   - `accept: */*`
   - `content-type: application/json`
   - `origin: https://lagoslife.app`
   - `referer: https://lagoslife.app/`
   - `cookie: <session_cookie>` (for authenticated calls)
   - `user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36`

2. **Authentication:**
   - `POST https://lagoslife.app/api/auth/login` with `{ "username": "...", "password": "..." }`.
     - Extract `Set-Cookie` headers (`name=value` joined by `"; "`).
     - If response has `code === "two_factor"` or `challenge`, prompt the user for the 6-digit 2FA code (support `method === "email"` resend via `POST /api/auth/2fa` `{ "action": "resend", "challenge": "..." }`) and complete login via `POST https://lagoslife.app/api/auth/2fa` with `{ "action": "login", "challenge": "...", "code": "123456" }` (passing interim cookies and merging returned `Set-Cookie` headers).
   - Also support importing an existing browser `Cookie` string directly.
   - `GET https://lagoslife.app/api/auth/me` returns `{ user: { id, username, name } }` (note: `/api/auth/me` does NOT include balance).

3. **Balance & Ledger:**
   - `GET https://lagoslife.app/api/save` returns `data.game.money` (wallet balance), `data.game.bank.saved` (bank savings), and `data.game.ledger` (latest 500 entries).

4. **Resolve Recipient Username → 20-char Hex ID:**
   - `GET https://lagoslife.app/api/players?q=<username>` returns `{ players: [...] }`.
   - Find the exact match where `player.username.toLowerCase() === cleanUsername` and use `player.id` as `to`.

5. **Send Money (`POST https://lagoslife.app/api/send`):**
   - Max per request: **`100_000_000_000` (`₦100B`)**. Automatically split larger transfers into `₦100B` chunks.
   - **Mandatory Per-Sender Cooldown:** Wait **`30_500 ms` (`30.5 seconds`)** after every successful `200` chunk before sending the next chunk from that account.
   - **Idempotency:** Send a unique `idempotency-key` header per chunk (e.g. `${jobId}_${chunkIndex}`) and reuse the exact same `idempotency-key` on retries. Before retrying a network timeout or 5xx, check `GET /api/save` (`game.money`) to verify it didn't already go through.
   - Payload: `{ "to": "<20_char_id>", "amount": <number_up_to_100B>, "pin": "<optional_4_digit_pin>" }`.
   - **PIN prompt:** If LagosLife returns an error mentioning `"pin"` or `"passcode"`, pause the job and show an inline input so the user can submit their 4-digit PIN and resume.
   - **2FA step elevation:** If LagosLife returns an error mentioning `"two-step"`, `"2fa"`, `"verification"`, or `"challenge"`, pause the job, let the user submit a 6-digit code, call `POST https://lagoslife.app/api/auth/2fa` with `{ "action": "step", "code": "123456" }` (merging any new `Set-Cookie` headers), and resume the chunk.
   - **HTTP 429:** Parse `retryIn || wait || retryAfter || cooldown` (if `< 120`, multiply by `1000` for ms) or fallback to `30_500 ms`, sleep, and retry.

### UI Requirements
- Login screen (Username/Password + 2FA modal, plus Cookie import tab).
- Dashboard showing live wallet balance, Single Send (with `100B`, `500B`, `1T`, `5T` chips + `K/M/B/T/Q` amount parser), Bulk Send, Pause/Resume/Stop controls, live chunk progress bar, and Estimated Finishing Time (ETA) based on the 30.5s cooldown per chunk.