# LagosLife Transfer API Integration Guide

> **Important Integration Notice (API Key vs. Cookie Auth):**
> LagosLife (`https://lagoslife.app`) **does not support API-key authentication** (`x-api-key` or `Authorization: Bearer <key>`). All authenticated LagosLife endpoints require a player **`Cookie` session (`ll_session=...; ll_pass=...`)** obtained via `POST /api/auth/login` (plus `POST /api/auth/2fa` if 2FA is enabled), along with a transaction `pin` / 2FA code when prompted.

---

## 1. Base URL

- **Production Base URL:** `https://lagoslife.app`
- **Development / Sandbox URL:** None documented or observed.

---

## 2. Authentication

- **Method:** Cookie-based session (`ll_session`, `ll_pass`, etc.) — **no API keys, Merchant IDs, or Secret Keys exist on LagosLife.**
- **How to obtain a session:**
  1. `POST https://lagoslife.app/api/auth/login` with JSON body:
     ```json
     {
       "username": "YOUR_USERNAME",
       "password": "YOUR_PASSWORD"
     }
     ```
     - **Success (`200`):** Issues `Set-Cookie: ll_session=...` (and `ll_pass=...`).
     - **2FA Challenge (`200`):** Returns `{ "code": "two_factor", "challenge": "<TOKEN>", "method": "...", "to": "..." }`. Complete it via `POST https://lagoslife.app/api/auth/2fa` with:
       ```json
       {
         "action": "login",
         "challenge": "<TOKEN>",
         "code": "123456"
       }
       ```
  2. Verify session anytime via `GET https://lagoslife.app/api/auth/me` (returns `{ "user": { "id", "username", "name", ... } }`).
- **Required Auth Header on Transfer Requests:**
  - `Cookie: ll_session=<SESSION_COOKIE>; ll_pass=<PASS_COOKIE>`
  - *(Plus `pin` / `code` / `twoStep` in the JSON body if the account has Transaction PIN or step-up 2FA enabled.)*

---

## 3. Transfer Endpoint

- **HTTP Method:** `POST`
- **Endpoint Path:** `/api/send` (`https://lagoslife.app/api/send`)
- **Required Request Headers:**
  - `Content-Type: application/json`
  - `Cookie: <LAGOSLIFE_SESSION_COOKIES>`
  - `Origin: https://lagoslife.app`
  - `Referer: https://lagoslife.app/`
  - `Accept: */*`
- **Optional Request Header:**
  - `idempotency-key: <UUIDv4>`

### Request Body Schema

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `to` | `string` | **Yes** | Recipient's **20-character LagosLife User ID** (resolved beforehand via `GET /api/players?q=<username>`). |
| `amount` | `number` | **Yes** | Integer Naira (`₦`) amount, **`<= 100,000,000,000` (`₦100B`)** per request. |
| `pin` | `string` | Conditional | Sender's 4- or 6-digit Transaction PIN (required if PIN protection is enabled on the account). |
| `code` | `string` | Conditional | 6-digit step-up 2FA email code (if challenged). |
| `twoStep` | `string` | Conditional | 6-digit step-up 2FA email code (sent alongside `code` when step-up 2FA is active). |
| `note` | `string` | No | Optional transfer note. |

- **Sender Identification:** Derived server-side by LagosLife from the `Cookie` (`ll_session` / `ll_pass`) — no `from` field is sent in the body.
- **Recipient Identification:** `to` (20-char user ID from `GET /api/players?q=<query>` -> `players[0].id`).

---

## 4. Response Specifications

### Success Response (`200 OK`)

```json
{
  "ok": true,
  "money": 15283400000000
}
```

- `ok`: `true`
- `money`: Updated sender wallet balance in Naira (`₦`).
- **Transaction / Reference ID:** **None returned** by `POST /api/send` (no `txId` or `reference` field is present in the response; idempotency is tracked via your request's `idempotency-key` header).

### Failed Responses & Status Codes

Failed calls return JSON `{ "error": "<message>", "code"?: "<error_code>" }`:

| HTTP Status | `code` (if present) | Meaning |
| :--- | :--- | :--- |
| `400` | — | Insufficient saved balance (`"You need ₦... and have ₦... saved..."`) or invalid amount/request. |
| `401` | `"pin"` / `"pin_wrong"` / `"pin_setup"` | Session not logged in (`"Please log in"`), Transaction PIN required (`"Enter your transaction PIN to send"`), wrong PIN, or step-up 2FA required (`two_step` / `two_factor`). |
| `403` | — | Step-up 2FA/PIN required, or recipient privacy restriction (`"@user only takes money from friends"`). |
| `404` | — | Recipient user ID not found. |
| `429` | — | Per-account 30s rate limit hit (may include `retryIn` in ms). |
| `5xx` | — | Upstream server error (ambiguous outcome; check balance before retrying). |

---

## 5. Transaction Lifecycle

1. **Resolve Recipient ID:** `GET https://lagoslife.app/api/players?q=<username>` -> read `players[0].id`.
2. **Check Sender Balance (Pre-Check):** `GET https://lagoslife.app/api/save` -> read `game.money`.
3. **Initiate Transfer Chunk:** `POST https://lagoslife.app/api/send` (in chunks of `<= 100,000,000,000`).
4. **Handle Step-Up 2FA (if `401`/`403` requests verification):**
   - Trigger email code: `POST https://lagoslife.app/api/auth/2fa` with `{ "action": "send" }`.
   - Submit code: `POST https://lagoslife.app/api/auth/2fa` with `{ "action": "step", "code": "<6_DIGIT_CODE>" }` (updates session cookies) or pass `code` / `twoStep` in `/api/send`.
5. **Transaction Status / Verification / History Endpoints:** **Unavailable / Undocumented.** LagosLife does not expose a `GET /api/transactions/:id` endpoint. Balance verification is done by comparing `GET /api/save` (`game.money` and `game.ledger` `srv.transfer` entries) before and after `/api/send`.
6. **Webhooks / Callbacks:** **Not supported.**

---

## 6. Operational Requirements

- **Rate Limits:** Strict **30,000 ms (30s)** rolling cooldown **per sender account** on `POST /api/send`. Wait at least **30.5 seconds** between successful sends from the same account to avoid `429`.
- **Transfer Limits:** Maximum **`100,000,000,000` (`₦100B`)** per `/api/send` request. Larger transfers must be chunked sequentially (`30.5s` apart per sender).
- **Idempotency:** Supported via the `idempotency-key: <UUIDv4>` request header per chunk.
- **Timeout & Retry Behaviour:**
  - Never blindly auto-retry `5xx` or network timeouts without first checking `GET /api/save` (`game.money`) to confirm whether the chunk already landed.
  - On `429`, wait `retryIn` (or `>= 30.5s`) and retry with the same `idempotency-key`.
- **Prerequisites:** Valid `Cookie` session, Transaction PIN (if set), and recipient must accept transfers from non-friends (or be friends with the sender).

---

## 7. Examples

### cURL

```bash
# 1. Resolve recipient UID
curl -X GET "https://lagoslife.app/api/players?q=recipient_username" \
  -H "Cookie: ll_session=YOUR_LL_SESSION; ll_pass=YOUR_LL_PASS"

# 2. Check sender balance
curl -X GET "https://lagoslife.app/api/save" \
  -H "Cookie: ll_session=YOUR_LL_SESSION; ll_pass=YOUR_LL_PASS"

# 3. Send ₦100B (max chunk)
curl -X POST "https://lagoslife.app/api/send" \
  -H "Content-Type: application/json" \
  -H "Origin: https://lagoslife.app" \
  -H "Referer: https://lagoslife.app/" \
  -H "Cookie: ll_session=YOUR_LL_SESSION; ll_pass=YOUR_LL_PASS" \
  -H "idempotency-key: 550e8400-e29b-41d4-a716-446655440000" \
  -d '{
    "to": "RECIPIENT_20_CHAR_UID",
    "amount": 100000000000,
    "pin": "YOUR_TRANSACTION_PIN"
  }'
```

### JavaScript (`fetch`)

```javascript
const BASE_URL = "https://lagoslife.app";

async function sendLagosLifeChunk({ cookie, toUid, amount, pin, idempotencyKey }) {
  const res = await fetch(`${BASE_URL}/api/send`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "*/*",
      "Origin": BASE_URL,
      "Referer": `${BASE_URL}/`,
      "Cookie": cookie,
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify({
      to: toUid,
      amount, // must be <= 100_000_000_000
      ...(pin ? { pin } : {}),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${data.error || "Transfer failed"}`);
  }
  return data; // { ok: true, money: <newBalance> }
}
```
