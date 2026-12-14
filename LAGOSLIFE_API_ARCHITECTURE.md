# LagosLife / Vatarverse API Architecture

**Base URLs:** `https://lagoslife.app` | `https://vatarverse.com`  
**Auth:** Cookie-based (`ll_session`, `ll_pass`, `ll_vid`). Send `cookie`, `accept: application/json`, `origin`, `referer`, and browser `user-agent`.

---

## 1. Auth, Account Creation & Account Management
- `GET /api/captcha?for=register` → `{ siteKey }` (`null` when CAPTCHA is off).
- `POST /api/auth/register` → `{ username, password, name, email, adult: true, born }` (creates account + returns `Set-Cookie`).
- `POST /api/auth/login` → `{ username, password }`. Returns `Set-Cookie` or `{ code: "two_factor", challenge, method, to }`.
- `POST /api/auth/2fa`
  - Login 2FA: `{ action: "login", challenge, code }`
  - Request step-up code: `{ action: "send" }`
  - Verify step-up 2FA: `{ action: "step", code }` (returns elevated `Set-Cookie`).
- `GET /api/auth/me` → `{ user: { id, username, name, homeCity, cityNow } }`.
- **Account Management:** `POST /api/auth/username`, `POST /api/auth/password`, `POST /api/auth/email`, `POST /api/auth/email/verify`, `POST /api/auth/security`, `POST /api/auth/logout`, `POST /api/auth/logout-all`.

## 2. State, Players & World
- `GET /api/save` → `{ game: { money, location, stats, ... }, updatedAt }`. *(Do not `PUT /api/save` while another tab is open or you get `409 Conflict`.)*
- `GET /api/players?q=<username>` → `{ players: [{ id, username, name, online, look }] }` (20-char hex `id` is required for transfers/DMs).
- `GET /api/bills?people=1&q=<username>` → fallback player lookup.
- `GET/POST /api/world` → city travel & world state.

## 3. Transfers & PINs
- `POST /api/send` → `{ to: targetUid, amount, pin?, note? }`
  - **Max per request:** `1,000,000,000,000` (₦1T). Split larger totals into chunks.
  - **Responses:** `200` success; `401 { code: "pin" }` needs transaction PIN; `401` with 2FA message needs `/api/auth/2fa` step; `429` rate limited (~30s cooldown between sends).
- `GET /api/send-pin` → check PIN status.
- `POST /api/send-pin` → `{ action: "set" | "change", pin, password, code? }`.

## 4. Parties, Homes & Spraying
- `GET /api/events` → active parties/events (`place`, `host`, `isLiveNow`).
- `POST /api/homes/door` → `{ door: "open" | "closed", cap: 50 }`.
- `GET /api/homes/<hostUid>` → enter house (`403` = door locked → `POST /api/homes/<hostUid>/knock`).
- `GET /api/room?host=<hostUid>&since=0` & `POST /api/room` `{ host, text }` → read/send room chat.
- `POST /api/spray/party` → `{ host: hostUid, to: targetUid, stack, pin? }` (or `{ at: venue, to, stack, pin? }` for event venues; `stack`: `k1, k5, k50, k500, m5, m50, b1`, etc.).

## 5. DMs & Messaging
- `GET /api/messages` → `{ threads, archived }` (`unread`, `id`, `username`, `last.body`, `at`).
- `GET /api/messages/requests` → unopened message requests.
- `POST /api/messages` → `{ to: targetUid, body }`.
- `POST /api/messages/read` → `{ with: targetUid }`.

## 6. Voting, Governance & Events
- `GET /api/gov` → current election/governance state, candidates & bills.
- `POST /api/gov/vote` → submit governance/election vote.
- `POST /api/gov/run` / `POST /api/gov/policy` → run for office / policy actions.
- `POST /api/board/vote` → board/poll voting.
- `GET /api/gl/album` & `POST /api/gl/album` `{ op: "sync" | "drop", set, k, id }` → city stamps & album drops.
- `GET /api/hunt` & `GET /api/cco/games` → daily hunt & live event games.

## 7. Key Implementation Rules for Any AI Builder
1. **Single session per account:** Concurrent tabs/workers calling `/api/save` cause `409 Conflict` or invalidate cookies (`401`).
2. **Idempotency & Rate Limits:** Always respect `429` (`retryAfterMs` / ~30.5s send cooldown) and never auto-resume paused transfers on server boot.
3. **2FA Automation:** Either forward `noreply@auth.vatar.com` emails or poll Gmail IMAP (`imapflow`) for 6-digit codes and submit to `POST /api/auth/2fa` `{ action: "step", code }`.
