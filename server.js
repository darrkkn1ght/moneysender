import express from "express";
import cors from "cors";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { ImapFlow } from "imapflow";
import {
  initDb,
  getDbMode,
  upsertReceipt,
  getReceiptById,
  getReceiptsBySender,
  getAdminDailyStats,
  getSiteSettings,
  setSiteSettings,
  getOrCreateAuto2faAlias,
  saveInbound2faEmail,
  getFresh2faCode,
  mark2faCodeUsed,
  saveClientSession,
  loadClientSession,
  deleteClientSession,
  upsertClientJob,
  listUserHistory,
  loadResumableJobs,
  loadLatestSessionByUser,
  getFullAuditExport,
  getJsonSetting,
  setJsonSetting
} from "./db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || process.env.ADMIN_PIN || "2026";
const GIST_STUDIO_PASSCODE = process.env.GIST_STUDIO_PASSCODE || "GistPro2026";
const GIST_VIP_PASSCODE =
  process.env.GIST_VIP_PASSCODE && process.env.GIST_VIP_PASSCODE !== "GistVip500"
    ? process.env.GIST_VIP_PASSCODE
    : "GistVip2026";
const LOCKED_STUDIO_HANDLES = new Set(["shawtypearl"]);

function isLockedStudioText(val) {
  const s = String(val || "").toLowerCase();
  for (const h of LOCKED_STUDIO_HANDLES) {
    if (s.includes(h)) return true;
  }
  return false;
}
const MAX_TRANSFER_CHUNK = 1_000_000_000_000; // 1 Trillion max per request enforced by LagosLife API

app.use(cors());

// Auto-redirect legacy *.onrender.com traffic to our official 24/7 home
app.use((req, res, next) => {
  const host = String(req.headers.host || "").toLowerCase();
  if (
    host.endsWith(".onrender.com") &&
    req.path !== "/health" &&
    req.path !== "/api/health" &&
    !req.path.startsWith("/api/")
  ) {
    return res.redirect(301, `https://send.tomiwabuilds.online${req.originalUrl}`);
  }
  next();
});

app.use(express.json({ limit: "50mb" }));

let maintenanceMode = process.env.MAINTENANCE_MODE === "true";

app.use((req, res, next) => {
  if (!maintenanceMode) return next();
  if (
    req.path === "/health" ||
    req.path === "/api/health" ||
    req.path === "/owner" ||
    req.path === "/gist-studio" ||
    req.path === "/gist-studio/" ||
    req.path === "/gist-vip" ||
    req.path === "/gist-vip/" ||
    req.path.startsWith("/api/gist-studio/") ||
    req.path === "/api/webhook/2fa" ||
    req.path.startsWith("/receipt/") ||
    req.path.startsWith("/api/receipt/") ||
    req.path.startsWith("/api/admin/")
  ) {
    return next();
  }
  if (req.path.startsWith("/api/")) {
    return res.status(503).json({
      error: "MoneySender is temporarily paused for maintenance while we check LagosLife updates."
    });
  }
  return res.status(503).send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MoneySender — Paused</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;padding:20px;">
  <div style="max-width:440px;background:#fff;border:1px solid rgba(15,23,42,.08);border-radius:20px;padding:28px;text-align:center;box-shadow:0 12px 30px rgba(15,23,42,.06);">
    <div style="font-size:32px;margin-bottom:10px;">⏸️</div>
    <h2 style="margin:0 0 8px;">MoneySender Temporarily Paused</h2>
    <p style="margin:0 0 18px;font-size:14px;color:#64748b;line-height:1.5;">
      We paused MoneySender while checking recent LagosLife transfer &amp; account rules to keep everyone's accounts safe.
    </p>
    <a href="https://chat.whatsapp.com/FjdVnY3RKZ42kPGVzuIiwG" target="_blank" rel="noopener" style="display:inline-block;background:#16a34a;color:#fff;text-decoration:none;padding:11px 18px;border-radius:12px;font-size:13px;font-weight:700;">
      💬 Join WhatsApp Community for Updates
    </a>
  </div>
</body>
</html>`);
});

// Only genuinely public assets are served statically
app.use(express.static(path.join(__dirname, "public"), {
  setHeaders: (res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }
}));

app.get("/api/health", (req, res) => {
  res.json({ ok: true, engine: "precision_millisecond", cooldownMs: SEND_COOLDOWN_MS, version: "30.50s_zero_cooldown" });
});

const DATA_DIR = path.join(__dirname, "data");
const ACCOUNTS_FILE = path.join(DATA_DIR, "accounts.json");
const JOBS_FILE = path.join(DATA_DIR, "jobs.json");
const LEDGER_FILE = path.join(DATA_DIR, "ledger.json");
const PRIVATE_ADMIN_DIR = path.join(__dirname, "private_admin");
const GIST_STUDIO_DIR = path.join(__dirname, "gist_studio");
const GIST_CLIENT_1000_FILE = path.join(DATA_DIR, "gist_client_1000.json");
const GIST_CLIENT_500_FILE = path.join(DATA_DIR, "gist_client_500.json");

// In-memory sessions & active transfer workers
const adminSessions = new Map(); // token -> { createdAt, ip }
const loginAttempts = new Map(); // ip -> { count, lockedUntil }
const gistStudioSessions = new Map(); // token -> { studioId, createdAt, ip }
const studioLoginAttempts = new Map(); // ip -> { count, lockedUntil }
const studioJobs = []; // Isolated job list for /gist-studio
const vipStudioJobs = []; // Isolated job list for /gist-vip
const STUDIO_PROFILES = {
  pro: { id: "pro", passcode: GIST_STUDIO_PASSCODE, fleetFile: GIST_CLIENT_1000_FILE, jobs: studioJobs, cachedFleet: null },
  vip: { id: "vip", passcode: GIST_VIP_PASSCODE, fleetFile: GIST_CLIENT_500_FILE, jobs: vipStudioJobs, cachedFleet: null },
};
const activeStudioWorkers = new Map(); // jobId -> { cancelRequested }
const activeJobs = new Map();
const cachedBalances = new Map();
const clientSessions = new Map(); // token -> { account, jobs: [] }

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitInterval(delayMs, workerState) {
  const startTime = Date.now();
  while (!workerState?.cancelled) {
    while (workerState?.paused && !workerState?.cancelled) {
      await sleep(250);
    }
    if (workerState?.cancelled) break;
    const elapsed = Date.now() - startTime;
    if (elapsed >= delayMs) break;
    const remaining = delayMs - elapsed;
    await sleep(Math.min(50, Math.max(5, remaining)));
  }
}

// =============================================================
// PRECISION MILLISECOND ENGINE (Zero-Lag Rate Limit Manager)
// =============================================================
// LagosLife enforces a strict 30,000ms (30s) rolling rate limit per account on POST /api/send.
// Firing at 30,500ms (30.5s) guarantees every transaction clears on the first attempt
// with zero 429 cooldown bounce-backs.
const SEND_COOLDOWN_MS = 30500;
const accountLastSendTimes = new Map(); // accountKey -> timestamp of last successful send (ms)

function getAccountCooldownKey(cookie) {
  if (!cookie) return "unknown";
  try {
    const passMatch = String(cookie).match(/ll_pass=([^;]+)/);
    if (passMatch) {
      const decoded = Buffer.from(passMatch[1].split(".")[0], "base64").toString("utf8");
      const parsed = JSON.parse(decoded);
      if (parsed.u) return `user_${parsed.u.toLowerCase()}`;
      if (parsed.i) return `id_${parsed.i}`;
    }
    const sessMatch = String(cookie).match(/ll_session=([^;]+)/);
    if (sessMatch) return `sess_${sessMatch[1].slice(0, 24)}`;
  } catch { }
  return `cookie_${String(cookie).slice(0, 32)}`;
}

async function waitForPrecisionCooldown(cookie, workerState) {
  const key = getAccountCooldownKey(cookie);
  const lastSend = accountLastSendTimes.get(key) || 0;
  const elapsed = Date.now() - lastSend;
  if (elapsed < SEND_COOLDOWN_MS) {
    const waitMs = SEND_COOLDOWN_MS - elapsed;
    await waitInterval(waitMs, workerState);
  }
}

function recordSuccessfulSend(cookie) {
  const key = getAccountCooldownKey(cookie);
  accountLastSendTimes.set(key, Date.now());
}

function recordRateLimitHit(cookie, rawRetryOrData) {
  const key = getAccountCooldownKey(cookie);
  let waitMs = 0;
  if (typeof rawRetryOrData === "number" && rawRetryOrData > 0) {
    waitMs = rawRetryOrData < 120 ? rawRetryOrData * 1000 : rawRetryOrData;
  } else if (rawRetryOrData && typeof rawRetryOrData === "object") {
    const numeric = Number(rawRetryOrData.retryIn || rawRetryOrData.wait || rawRetryOrData.retryAfter || rawRetryOrData.cooldown || 0);
    if (numeric > 0) {
      waitMs = numeric < 120 ? numeric * 1000 : numeric;
    } else {
      const msg = String(rawRetryOrData.error || rawRetryOrData.message || "");
      const secMatch = msg.match(/(\d+(?:\.\d+)?)\s*(?:s|sec)/i);
      if (secMatch) waitMs = Math.ceil(parseFloat(secMatch[1]) * 1000);
    }
  }
  if (!waitMs || waitMs <= 0) waitMs = 5500;
  waitMs = Math.max(1000, waitMs + 500);
  // Set lastSend so after waitInterval(waitMs) completes, waitForPrecisionCooldown sees elapsed >= SEND_COOLDOWN_MS
  accountLastSendTimes.set(key, Date.now() + waitMs - SEND_COOLDOWN_MS);
  return waitMs;
}

async function readJson(file, def = []) {
  try {
    const raw = await fs.readFile(file, "utf8");
    return JSON.parse(raw);
  } catch {
    return def;
  }
}

async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2), "utf8");
}

// -------------------------------------------------------------
// Authentication Helpers
// -------------------------------------------------------------
function parseCookies(req) {
  const list = {};
  const rc = req.headers.cookie;
  if (rc) {
    rc.split(";").forEach(c => {
      const parts = c.split("=");
      list[parts.shift().trim()] = decodeURI(parts.join("="));
    });
  }
  return list;
}

function mergeCookies(baseCookie, setCookieHeaders) {
  if (!setCookieHeaders || !setCookieHeaders.length) return baseCookie;
  const cookieMap = new Map();
  if (baseCookie) {
    baseCookie.split(";").forEach(part => {
      const idx = part.indexOf("=");
      if (idx !== -1) {
        cookieMap.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
      }
    });
  }
  for (const c of setCookieHeaders) {
    const raw = c.split(";")[0];
    const idx = raw.indexOf("=");
    if (idx !== -1) {
      cookieMap.set(raw.slice(0, idx).trim(), raw.slice(idx + 1).trim());
    }
  }
  return Array.from(cookieMap.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
}

function checkAdminAuth(req) {
  const cookies = parseCookies(req);
  const token = req.headers["x-admin-token"] || cookies.ll_admin_session;
  if (token && adminSessions.has(token)) {
    return true;
  }
  const pin = req.headers["x-admin-pin"] || req.query.pin;
  if (pin && pin === ADMIN_PASSCODE) {
    return true;
  }
  return false;
}

function requireAdminAuth(req, res, next) {
  if (checkAdminAuth(req)) {
    return next();
  }
  return res.status(401).json({ error: "Access Denied: Master Authentication Required." });
}

function parseAmount(raw) {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number") return isFinite(raw) && raw > 0 ? raw : 0;
  const s = String(raw).trim().toLowerCase().replace(/,/g, "").replace(/₦/g, "").replace(/\s/g, "");
  if (!s) return 0;
  const m = s.match(/^(\d+(?:\.\d+)?)([kmbtq])?$/);
  if (m) {
    const val = parseFloat(m[1]);
    const unit = m[2];
    if (unit === "q") return Math.round(val * 1e15);
    if (unit === "t") return Math.round(val * 1e12);
    if (unit === "b") return Math.round(val * 1e9);
    if (unit === "m") return Math.round(val * 1e6);
    if (unit === "k") return Math.round(val * 1e3);
    return Math.round(val);
  }
  if (s.endsWith("q")) return Math.round(parseFloat(s) * 1e15) || 0;
  if (s.endsWith("t")) return Math.round(parseFloat(s) * 1e12) || 0;
  if (s.endsWith("b")) return Math.round(parseFloat(s) * 1e9) || 0;
  if (s.endsWith("m")) return Math.round(parseFloat(s) * 1e6) || 0;
  if (s.endsWith("k")) return Math.round(parseFloat(s) * 1e3) || 0;
  return Math.round(parseFloat(s)) || 0;
}

// Parse bulk recipient lines safely without corrupting usernames starting with digits or misparsing numbers
function parseBulkRecipientEntries(rawList, defaultAmountPerUser) {
  const fallbackAmt = parseAmount(defaultAmountPerUser) || MAX_TRANSFER_CHUNK;
  const lines = [];

  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (item && typeof item === "object" && item.rawInput) {
        lines.push(item);
      } else if (item !== null && item !== undefined) {
        // Split by newline or comma ONLY when comma is not inside a formatted number like 50,000,000,000
        const sub = String(item).split(/\r?\n|,(?!\d{3})\s*/);
        for (const s of sub) {
          if (s && s.trim()) lines.push(s.trim());
        }
      }
    }
  } else if (typeof rawList === "string") {
    const sub = rawList.split(/\r?\n|,(?!\d{3})\s*/);
    for (const s of sub) {
      if (s && s.trim()) lines.push(s.trim());
    }
  }

  const queue = [];
  for (const entry of lines) {
    if (typeof entry === "object" && entry.rawInput) {
      const tAmt = Number(entry.targetAmount) || fallbackAmt;
      const rem = entry.remaining !== undefined ? Number(entry.remaining) : tAmt;
      queue.push({
        rawInput: String(entry.rawInput).trim(),
        targetAmount: tAmt,
        remaining: Math.max(0, rem),
        sent: Number(entry.sent) || 0,
        txCount: Number(entry.txCount) || 0,
        completed: Boolean(entry.completed || rem <= 0),
        resolvedId: entry.resolvedId || null,
        resolvedUsername: entry.resolvedUsername || null
      });
      continue;
    }

    // Strip only genuine list numbering ("1. ", "2) ") or bullet symbols ("- ", "• ") — never strip digits from usernames!
    let cleaned = String(entry)
      .trim()
      .replace(/^\s*(?:\d+[\.\)]\s+|[\-\*\•]+\s*)/, "")
      .replace(/^[\"\'\s]+|[\"\'\,\s]+$/g, "")
      .trim();

    if (!cleaned) continue;

    let targetUser = cleaned;
    let userTargetAmt = fallbackAmt;

    // Check if the line ends with an explicit custom amount: e.g. "@user 50b", "user: 200B", "user 50,000,000,000"
    // Only match if the trailing token has an explicit unit (k/m/b/t/q) OR is >= 1,000,000 (7+ digits or comma groups)
    const customMatch = cleaned.match(/^(.+?)[\s:=\-]+(₦?\s*\d[\d,]*(?:\.\d+)?\s*[kmbtqKMBTQ]|₦?\s*\d{1,3}(?:,\d{3}){2,}|₦?\s*\d{7,})$/);
    if (customMatch) {
      const candidateUser = customMatch[1].trim().replace(/[:=\-]+$/, "").trim();
      const candidateAmt = parseAmount(customMatch[2]);
      if (candidateUser && candidateAmt > 0) {
        targetUser = candidateUser;
        userTargetAmt = candidateAmt;
      }
    }

    targetUser = targetUser.replace(/^@/, "").trim();
    if (!targetUser) continue;

    queue.push({
      rawInput: targetUser,
      targetAmount: userTargetAmt,
      remaining: userTargetAmt,
      sent: 0,
      txCount: 0,
      completed: false,
      resolvedId: null,
      resolvedUsername: null
    });
  }

  return queue;
}

// -------------------------------------------------------------
// Core Known Usernames Map
// -------------------------------------------------------------
const USERNAME_MAP = {
  "blaqsebastian": "7785cae4f157450490d5",
  "sebastian": "7785cae4f157450490d5",
  "milespete": "bc745837935d45efbf47",
  "miles": "bc745837935d45efbf47",
  "princedavid": "7e791760cd644f13ba5a",
  "mr_who": "d4f4aed94d6e491989cf",
  "lldc": "802ef46ea4eb4b1b8b47",
  "kvngdre": "1ab3a45045544574afe8",
  "dre": "1ab3a45045544574afe8",
  "bigola2823": "6e3c4bdaac6f4765ba52",
  "mr_ace": "6e3c4bdaac6f4765ba52",
  "_iamking_": "7b17dab5715d43c1b042",
  "iamking": "7b17dab5715d43c1b042",
  "annie05": "156cda27568c4876b9ec"
};

// Fast Offline Contacts Cache (26,000+ players loaded from disk)
const CONTACTS_MAP = new Map();
(async () => {
  try {
    const contactsPath = path.join(__dirname, "mega_contacts_list.json");
    if (await fs.stat(contactsPath).catch(() => null)) {
      const raw = await fs.readFile(contactsPath, "utf8");
      const list = JSON.parse(raw);
      for (const item of list) {
        if (item.username && item.id) {
          const u = String(item.username).toLowerCase().replace(/^@/, "").trim();
          CONTACTS_MAP.set(u, { id: item.id, username: item.username.replace(/^@/, ""), name: item.name });
        }
      }
      console.log(`⚡ Cached ${CONTACTS_MAP.size} offline contacts for instant 0ms username resolution.`);
    }
  } catch (err) {
    console.error("Error loading mega contacts into cache:", err.message);
  }
})();

async function resolveTargetIdAsync(input, cookie) {
  if (!input) return null;
  // Strip numbered list prefixes like "1. " or "2) " and surrounding quotes/spaces without eating usernames or hex IDs
  let trimmed = String(input)
    .trim()
    .replace(/^\s*\d+[\.\)]\s+/, "")
    .replace(/^[\-\*\•\)\(\]\"\'\s]+/, "")
    .replace(/[\"\'\,\s]+$/g, "")
    .trim();

  // 1. Check if URL with ?with=... or ?host=... or ?of=...
  const urlMatch = trimmed.match(/[?&](?:with|host|of)=([a-f0-9]{16,})/i);
  if (urlMatch) return { id: urlMatch[1], username: urlMatch[1] };

  // 2. Check if player profile URL
  const profileMatch = trimmed.match(/lagoslife\.app\/.*?([a-f0-9]{16,})/i);
  if (profileMatch) return { id: profileMatch[1], username: profileMatch[1] };

  // 3. Check if exact 20-character hex ID (with or without leading @)
  const hexCandidate = trimmed.replace(/^@/, "");
  if (/^[a-f0-9]{20}$/i.test(hexCandidate)) {
    return { id: hexCandidate.toLowerCase(), username: hexCandidate.toLowerCase() };
  }

  // 4. Check known static map
  const clean = hexCandidate.toLowerCase();
  if (USERNAME_MAP[clean]) {
    return { id: USERNAME_MAP[clean], username: clean };
  }

  // 5. Check offline contacts cache (instant, no rate limits)
  if (CONTACTS_MAP.has(clean)) {
    const c = CONTACTS_MAP.get(clean);
    return { id: c.id, username: c.username, name: c.name };
  }

  // 6. Query LagosLife APIs live to resolve username (require exact username match so typos never pay the wrong player)
  const searchTerms = [clean];
  const strippedUnderscore = clean.replace(/^_+|_+$/g, "");
  if (strippedUnderscore && strippedUnderscore !== clean) {
    searchTerms.push(strippedUnderscore);
  }

  const reqHeaders = {
    "accept": "application/json",
    "cookie": cookie || "",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
  };

  for (const term of searchTerms) {
    try {
      const res = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(term)}`, { headers: reqHeaders });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const players = data.players || [];
        const exact = players.find(p => {
          const u = (p.username || "").toLowerCase();
          return u === clean || u === term;
        });
        if (exact && exact.id) {
          CONTACTS_MAP.set(clean, { id: exact.id, username: exact.username, name: exact.name });
          return { id: exact.id, username: exact.username, name: exact.name, avatar: exact.look };
        }
      }
    } catch (err) {
      console.error("Resolve /api/players error:", err.message);
    }

    try {
      const resBills = await fetch(`https://lagoslife.app/api/bills?people=1&q=${encodeURIComponent(term)}`, { headers: reqHeaders });
      if (resBills.ok) {
        const bData = await resBills.json().catch(() => ({}));
        const people = bData.people || bData.players || bData.users || [];
        const exact = people.find(p => {
          const u = (p.username || "").toLowerCase();
          return u === clean || u === term;
        });
        if (exact && exact.id) {
          CONTACTS_MAP.set(clean, { id: exact.id, username: exact.username, name: exact.name });
          return { id: exact.id, username: exact.username, name: exact.name, avatar: exact.look };
        }
      }
    } catch { }
  }

  // 7. Check active parties list (/api/parties) and current save state (/api/save)
  try {
    const pRes = await fetch("https://lagoslife.app/api/parties", { headers: reqHeaders });
    if (pRes.ok) {
      const pData = await pRes.json().catch(() => ({}));
      const parties = Array.isArray(pData.parties) ? pData.parties : [];
      const found = parties.find(
        p => (p.username || "").toLowerCase() === clean || (p.host || "").toLowerCase() === clean || (p.id || "").toLowerCase() === clean
      );
      if (found && (found.host || found.id)) {
        const hid = found.host || found.id;
        const huser = found.username || clean;
        CONTACTS_MAP.set(clean, { id: hid, username: huser, name: found.name });
        return { id: hid, username: huser, name: found.name };
      }
    }
  } catch { }

  try {
    const sRes = await fetch("https://lagoslife.app/api/save", { headers: reqHeaders });
    if (sRes.ok) {
      const sData = await sRes.json().catch(() => ({}));
      const pool = [
        ...(Array.isArray(sData.players) ? sData.players : []),
        ...(Array.isArray(sData.guests) ? sData.guests : []),
        ...(sData.me ? [sData.me] : [])
      ];
      const found = pool.find(p => (p.username || "").toLowerCase() === clean || (p.id || "").toLowerCase() === clean);
      if (found && found.id) {
        CONTACTS_MAP.set(clean, { id: found.id, username: found.username || clean, name: found.name });
        return { id: found.id, username: found.username || clean, name: found.name };
      }
    }
  } catch { }

  return null;
}

// -------------------------------------------------------------
// Core LagosLife API Functions
// -------------------------------------------------------------
async function fetchAccountData(cookie) {
  try {
    const res = await fetch("https://lagoslife.app/api/save", {
      headers: {
        "accept": "application/json",
        "cookie": cookie,
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36"
      }
    });
    if (!res.ok) return { ok: false, status: res.status };
    const data = await res.json();
    const money = data.game?.money ?? data.snap?.cash ?? data.cash ?? null;
    const name = data.game?.sim?.name || data.game?.owner?.name || null;
    return { ok: true, money, name, full: data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function sendMoney(cookie, to, amount, key, twoStepCode, pin) {
  try {
    const body = { to, amount };
    const effectivePin = pin || twoStepCode;
    if (effectivePin && String(effectivePin).trim()) {
      body.pin = String(effectivePin).trim();
    }
    if (twoStepCode && String(twoStepCode).trim() && twoStepCode !== pin) {
      const codeStr = String(twoStepCode).trim();
      body.code = codeStr;
      body.twoStep = codeStr;
    }
    const headers = {
      "accept": "*/*",
      "cache-control": "no-cache",
      "pragma": "no-cache",
      "content-type": "application/json",
      "origin": "https://lagoslife.app",
      "referer": "https://lagoslife.app/",
      "cookie": cookie,
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36"
    };
    if (key) headers["idempotency-key"] = key;
    let res = await fetch("https://lagoslife.app/api/send", {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });
    let data = await res.json().catch(() => ({}));
    if (res.status === 409 && data?.code === "money_guard_confirm") {
      res = await fetch("https://lagoslife.app/api/send", {
        method: "POST",
        headers,
        body: JSON.stringify({ ...body, guardOk: true })
      });
      data = await res.json().catch(() => ({}));
    }
    return { status: res.status, data };
  } catch (err) {
    return { status: 0, error: err.message };
  }
}

// -------------------------------------------------------------
// Ledger & Audit Log Recording
// -------------------------------------------------------------
async function recordLedgerEntry(entry) {
  try {
    const ledger = await readJson(LEDGER_FILE, []);
    const idx = ledger.findIndex(x => x.id === entry.id);
    if (idx >= 0) {
      ledger[idx] = { ...ledger[idx], ...entry };
    } else {
      ledger.unshift({
        id: entry.id || `rec_${Date.now()}_${Math.random().toString(36).slice(7)}`,
        timestamp: entry.timestamp || Date.now(),
        timeStr: new Date(entry.timestamp || Date.now()).toLocaleString("en-GB", {
          day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true
        }),
        ...entry
      });
    }
    await writeJson(LEDGER_FILE, ledger);
  } catch (err) {
    console.error("Ledger write error:", err.message);
  }
}

// -------------------------------------------------------------
// Admin Authentication Routes
// -------------------------------------------------------------

// Admin Login
app.post("/api/admin/login", (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const attempt = loginAttempts.get(ip) || { count: 0, lockedUntil: 0 };

  if (attempt.lockedUntil > now) {
    const waitSec = Math.ceil((attempt.lockedUntil - now) / 1000);
    return res.status(429).json({ error: `Too many failed attempts. Try again in ${waitSec}s.` });
  }

  const { passcode } = req.body;
  if (!passcode || passcode !== ADMIN_PASSCODE) {
    attempt.count++;
    if (attempt.count >= 5) {
      attempt.lockedUntil = now + 15 * 60 * 1000; // 15 min lockout
    }
    loginAttempts.set(ip, attempt);
    return res.status(401).json({ error: "Invalid master security code." });
  }

  // Clear failed attempts on success
  loginAttempts.delete(ip);

  // Generate cryptographic session token
  const token = "adm_" + crypto.randomBytes(32).toString("hex");
  adminSessions.set(token, { createdAt: now, ip });

  // Set secure HTTP-only cookie
  res.setHeader("Set-Cookie", `ll_admin_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
  res.json({ success: true, token });
});

// Admin Logout
app.post("/api/admin/logout", (req, res) => {
  const cookies = parseCookies(req);
  const token = req.headers["x-admin-token"] || cookies.ll_admin_session;
  if (token) adminSessions.delete(token);

  res.setHeader("Set-Cookie", "ll_admin_session=; Path=/; HttpOnly; Max-Age=0");
  res.json({ success: true, message: "Logged out successfully" });
});

// -------------------------------------------------------------
// Admin Dashboard & Protected View Serving
// -------------------------------------------------------------

// Master Admin View
app.get(["/admin", "/master", "/vault"], (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  if (checkAdminAuth(req)) {
    return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "admin.html"));
  }
  return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "login.html"));
});

// Dedicated Login Page
app.get("/login", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  if (checkAdminAuth(req)) {
    return res.redirect("/admin");
  }
  return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "login.html"));
});

// Protected Admin Static Assets
app.get("/admin-assets/style.css", (req, res) => {
  if (checkAdminAuth(req)) {
    res.setHeader("Content-Type", "text/css");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "style.css"));
  }
  res.status(403).send("Forbidden");
});

app.get("/admin-assets/app.js", (req, res) => {
  if (checkAdminAuth(req)) {
    res.setHeader("Content-Type", "application/javascript");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "app.js"));
  }
  res.status(403).send("Forbidden");
});

// -------------------------------------------------------------
// Admin Data & Control APIs (All Require Authentication)
// -------------------------------------------------------------

// Accounts Overview (Sanitized - Never leaks raw cookies!)
app.get("/api/accounts", requireAdminAuth, async (req, res) => {
  const accounts = await readJson(ACCOUNTS_FILE, []);
  const now = Date.now();
  const enriched = new Array(accounts.length);

  // Identify accounts needing fresh data
  const toFetch = [];
  for (let i = 0; i < accounts.length; i++) {
    const acc = accounts[i];
    let cached = cachedBalances.get(acc.id);
    if (!cached || now - cached.timestamp > 30000) {
      toFetch.push({ idx: i, acc });
    } else {
      enriched[i] = {
        id: acc.id,
        name: acc.name,
        user: acc.user,
        uid: acc.uid,
        money: cached.money,
        status: cached.status
      };
    }
  }

  // Concurrently fetch stale accounts in pools of 15
  if (toFetch.length > 0) {
    const CONCURRENCY = 15;
    let ptr = 0;
    async function worker() {
      while (ptr < toFetch.length) {
        const item = toFetch[ptr++];
        const live = await fetchAccountData(item.acc.cookie);
        const cached = {
          money: live.ok ? live.money : (cachedBalances.get(item.acc.id)?.money || 0),
          status: live.ok ? "ACTIVE" : (live.status === 401 ? "EXPIRED" : "ERROR"),
          timestamp: Date.now()
        };
        cachedBalances.set(item.acc.id, cached);
        enriched[item.idx] = {
          id: item.acc.id,
          name: item.acc.name,
          user: item.acc.user,
          uid: item.acc.uid,
          money: cached.money,
          status: cached.status
        };
      }
    }
    const workers = Array.from({ length: Math.min(CONCURRENCY, toFetch.length) }, () => worker());
    await Promise.all(workers);
  }

  res.json(enriched);
});

// Update Cookie for Account
app.post("/api/accounts/update-cookie", requireAdminAuth, async (req, res) => {
  const { accountId, cookie } = req.body;
  if (!accountId || !cookie) return res.status(400).json({ error: "accountId and cookie required" });

  const accounts = await readJson(ACCOUNTS_FILE, []);
  const idx = accounts.findIndex(a => a.id === accountId);
  if (idx === -1) return res.status(404).json({ error: "Account not found" });

  accounts[idx].cookie = cookie.trim();
  await writeJson(ACCOUNTS_FILE, accounts);
  cachedBalances.delete(accountId);

  res.json({ success: true, message: "Session cookie updated" });
});

// Resolve Recipient (Autocomplete)
app.get("/api/resolve-recipient", requireAdminAuth, async (req, res) => {
  const query = (req.query.q || "").trim();
  if (!query) return res.status(400).json({ error: "Query required" });

  const accounts = await readJson(ACCOUNTS_FILE, []);
  const activeAcc = accounts.find(a => a.cookie) || accounts[0];

  const resolved = await resolveTargetIdAsync(query, activeAcc?.cookie);
  if (!resolved) {
    return res.status(404).json({ error: `Could not find player '${query}'.` });
  }

  return res.json(resolved);
});

// Active Transfers (Running, Paused, or Scheduled)
app.get("/api/transfers/active", requireAdminAuth, async (req, res) => {
  const jobs = await readJson(JOBS_FILE, []);
  const serverActive = jobs.filter(j => j.status === "RUNNING" || j.status === "PAUSED" || j.status === "SCHEDULED");
  res.json(serverActive);
});

// Transfer History
app.get("/api/transfers/history", requireAdminAuth, async (req, res) => {
  const jobs = await readJson(JOBS_FILE, []);
  const serverHist = jobs.filter(j => j.status !== "RUNNING" && j.status !== "PAUSED" && j.status !== "SCHEDULED");
  res.json(serverHist.slice(0, 30));
});

// Helper: Revive worker loop if server rebooted while job was PAUSED or RUNNING, or when a SCHEDULED job triggers
function reviveJobWorker(job) {
  if (activeJobs.has(job.id)) return;
  const workerState = { cancelled: false, paused: false };
  activeJobs.set(job.id, workerState);

  (async () => {
    try {
      const accounts = await readJson(ACCOUNTS_FILE, []);
      const acc = accounts.find(a => a.id === job.accountId) || accounts.find(a => a.name === job.sender);
      if (!acc || !acc.cookie) {
        job.status = "FAILED";
        job.logs = job.logs || [];
        job.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Failed to execute: Sender account session unavailable.`);
        const jobs = await readJson(JOBS_FILE, []);
        const idx = jobs.findIndex(x => x.id === job.id);
        if (idx !== -1) jobs[idx] = job;
        await writeJson(JOBS_FILE, jobs);
        activeJobs.delete(job.id);
        return;
      }

      const jobs = await readJson(JOBS_FILE, []);
      const currentJob = jobs.find(x => x.id === job.id) || job;

      // Handle Batch Transfers
      if (currentJob.type === "BATCH" && (Array.isArray(currentJob.recipientQueue) || Array.isArray(currentJob.recipients))) {
        const defaultAmt = parseAmount(currentJob.amountPerUser || currentJob.chunkSize) || MAX_TRANSFER_CHUNK;
        if (!Array.isArray(currentJob.recipientQueue) || currentJob.recipientQueue.length === 0) {
          currentJob.recipientQueue = parseBulkRecipientEntries(currentJob.recipients || [], defaultAmt);
        }
        const queue = currentJob.recipientQueue;
        const maxChunk = MAX_TRANSFER_CHUNK;
        const delayMs = 250;
        let totalTxCount = currentJob.txCount || 0;

        for (let i = 0; i < queue.length; i++) {
          const entry = queue[i];
          if (!entry || entry.completed || entry.remaining <= 0) continue;

          while (workerState.paused && !workerState.cancelled) {
            await sleep(1000);
          }
          if (workerState.cancelled) break;

          let resolved = entry.resolvedId ? { id: entry.resolvedId, username: entry.resolvedUsername || entry.rawInput } : null;
          if (!resolved) {
            resolved = await resolveTargetIdAsync(entry.rawInput, acc.cookie);
            if (!resolved || !resolved.id) {
              entry.completed = true;
              entry.remaining = 0;
              currentJob.logs.push(`⚠️ Skipped unknown player: ${entry.rawInput}`);
              await writeJson(JOBS_FILE, jobs);
              continue;
            }
            entry.resolvedId = resolved.id;
            entry.resolvedUsername = resolved.username;
          }

          const userTotalChunks = Math.ceil(entry.targetAmount / maxChunk);

          while (entry.remaining > 0 && !workerState.cancelled) {
            while (workerState.paused && !workerState.cancelled) {
              await sleep(1000);
            }
            if (workerState.cancelled) break;

            const sendAmt = Math.min(maxChunk, entry.remaining);
            let sendSuccess = false;
            let attempts = 0;

            while (!sendSuccess && attempts < 4 && !workerState.cancelled) {
              attempts++;

              // Precision Millisecond Gate: Fire on exact 30.5s expiry
              await waitForPrecisionCooldown(acc.cookie, workerState);
              if (workerState.cancelled) break;

              const r = await sendMoney(acc.cookie, resolved.id, sendAmt, null, null, acc.pin);

              if (r.status === 200) {
                recordSuccessfulSend(acc.cookie);
                sendSuccess = true;
                entry.remaining = Math.max(0, entry.remaining - sendAmt);
                entry.sent = (entry.sent || 0) + sendAmt;
                entry.txCount = (entry.txCount || 0) + 1;
                if (entry.remaining <= 0) entry.completed = true;

                currentJob.remaining = queue.reduce((sum, item) => sum + (item.completed ? 0 : Math.max(0, item.remaining || 0)), 0);
                totalTxCount++;
                currentJob.txCount = totalTxCount;

                const chunkLabel = userTotalChunks > 1 ? ` (chunk ${entry.txCount}/${userTotalChunks})` : "";
                currentJob.logs.push(`[${new Date().toLocaleTimeString()}] [${i + 1}/${queue.length}] Sent ₦${sendAmt.toLocaleString()} to @${resolved.username}${chunkLabel} ✅`);
                await writeJson(JOBS_FILE, jobs);
                await recordLedgerEntry({ id: job.id, chunksCompleted: totalTxCount });
              } else if (r.status === 429) {
                const retryWait = recordRateLimitHit(acc.cookie, r.data);
                await waitInterval(retryWait, workerState);
              } else {
                const errMsg = r.data?.error || r.data?.message || JSON.stringify(r.data || r.error || `HTTP ${r.status}`);
                currentJob.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Error sending to @${resolved.username}: ${errMsg}`);
                await writeJson(JOBS_FILE, jobs);

                if (r.status === 400 && (String(errMsg).toLowerCase().includes("need") || String(errMsg).toLowerCase().includes("money") || String(errMsg).toLowerCase().includes("balance"))) {
                  currentJob.logs.push(`[${new Date().toLocaleTimeString()}] 🛑 Insufficient treasury balance. Pipeline stopped.`);
                  currentJob.status = "FAILED";
                  await writeJson(JOBS_FILE, jobs);
                  await recordLedgerEntry({ id: job.id, status: "FAILED", notes: `Failed: ${errMsg}` });
                  return;
                }
                await sleep(6000);
                break;
              }
            }

            if (!sendSuccess) {
              currentJob.logs.push(`⚠️ Skipping remaining chunks for @${resolved.username} due to transfer errors.`);
              await writeJson(JOBS_FILE, jobs);
              break;
            }
          }
        }

        if (currentJob.status === "RUNNING") {
          currentJob.status = workerState.cancelled ? "CANCELLED" : "COMPLETED";
        }
        await recordLedgerEntry({
          id: job.id,
          status: currentJob.status === "COMPLETED" ? "COMPLETED" : "STOPPED",
          chunksCompleted: totalTxCount
        });
        await writeJson(JOBS_FILE, jobs);
        activeJobs.delete(job.id);
        return;
      }

      // Handle Single and Split Transfers
      const delayMs = 250;
      const chunkSize = Math.min(Number(currentJob.chunkSize) || MAX_TRANSFER_CHUNK, MAX_TRANSFER_CHUNK);
      let remaining = Number(currentJob.remaining);
      let count = Number(currentJob.txCount) || 0;
      const totalTxs = currentJob.totalTxs || Math.ceil(currentJob.total / chunkSize);
      const resolvedTo = currentJob.target;

      while (remaining > 0 && !workerState.cancelled) {
        while (workerState.paused && !workerState.cancelled) {
          await sleep(1000);
        }
        if (workerState.cancelled) break;

        const sendAmount = Math.min(chunkSize, remaining);

        // Precision Millisecond Gate: Fire on exact 30.5s expiry
        await waitForPrecisionCooldown(acc.cookie, workerState);
        if (workerState.cancelled) break;

        count++;
        const r = await sendMoney(acc.cookie, resolvedTo, sendAmount, null, null, acc.pin);

        if (r.status === 200) {
          recordSuccessfulSend(acc.cookie);
          remaining -= sendAmount;
          currentJob.remaining = remaining;
          currentJob.txCount = count;
          currentJob.logs.push(`[${new Date().toLocaleTimeString()}] [${count}/${totalTxs}] Sent ₦${sendAmount.toLocaleString()} ✅`);
          await writeJson(JOBS_FILE, jobs);
          await recordLedgerEntry({ id: job.id, chunksCompleted: count });
        } else if (r.status === 429) {
          count--;
          const retryWait = recordRateLimitHit(acc.cookie, r.data);
          await waitInterval(retryWait, workerState);
        } else {
          const errMsg = r.data?.error || JSON.stringify(r.data || r.error);
          currentJob.logs.push(`[${new Date().toLocaleTimeString()}] Error ${r.status}: ${errMsg}`);
          if (r.status === 404 || (r.status === 400 && String(errMsg).includes("need"))) {
            currentJob.status = "FAILED";
            await writeJson(JOBS_FILE, jobs);
            await recordLedgerEntry({ id: job.id, status: "FAILED", notes: `Failed: ${errMsg}` });
            activeJobs.delete(job.id);
            return;
          }
          await writeJson(JOBS_FILE, jobs);
          await sleep(5000);
        }
      }

      if (!workerState.cancelled && currentJob.status === "RUNNING") {
        currentJob.status = "COMPLETED";
        currentJob.logs.push(`[${new Date().toLocaleTimeString()}] 🎉 Finished delivering ₦${Number(currentJob.total).toLocaleString()}!`);
        await recordLedgerEntry({ id: job.id, status: "COMPLETED", chunksCompleted: count });
      } else if (workerState.cancelled) {
        currentJob.status = "CANCELLED";
        await recordLedgerEntry({ id: job.id, status: "STOPPED", chunksCompleted: count });
      }
      await writeJson(JOBS_FILE, jobs);
      activeJobs.delete(job.id);
    } catch (err) {
      console.error("Worker error for job:", job.id, err);
      activeJobs.delete(job.id);
    }
  })();
}

// Background Scheduler: Checks and triggers queued jobs when their appointed time arrives
async function checkScheduledQueue() {
  try {
    const jobs = await readJson(JOBS_FILE, []);
    const now = Date.now();
    let updated = false;

    for (const job of jobs) {
      if (job.status === "SCHEDULED" && job.scheduledTimestamp && job.scheduledTimestamp <= now) {
        job.status = "RUNNING";
        job.logs = job.logs || [];
        job.logs.push(`[${new Date().toLocaleTimeString()}] ⏰ Scheduled time reached (${new Date(job.scheduledTimestamp).toLocaleTimeString()}). Commencing pipeline!`);
        await recordLedgerEntry({ id: job.id, status: "RUNNING", notes: "Scheduled transfer triggered automatically" });
        reviveJobWorker(job);
        updated = true;
      }
    }

    if (updated) {
      await writeJson(JOBS_FILE, jobs);
    }

    // Also check active client sessions for scheduled transfers
    for (const session of clientSessions.values()) {
      if (!session || !Array.isArray(session.jobs)) continue;
      for (const cJob of session.jobs) {
        if (cJob.status === "SCHEDULED" && cJob.scheduledTimestamp && cJob.scheduledTimestamp <= now) {
          cJob.status = "RUNNING";
          cJob.logs = cJob.logs || [];
          cJob.logs.push(`[${new Date().toLocaleTimeString()}] ⏰ Scheduled time reached (${new Date(cJob.scheduledTimestamp).toLocaleTimeString()}). Commencing transfer!`);
          runClientWorker(cJob, session);
        }
      }
    }
  } catch (err) {
    console.error("Scheduled queue check error:", err.message);
  }
}

// Start recurring scheduler tick every 5 seconds
setInterval(checkScheduledQueue, 5000);
checkScheduledQueue();

// Start Scheduled Job Immediately Ahead of Time
app.post("/api/transfers/start-now", requireAdminAuth, async (req, res) => {
  const { jobId } = req.body;
  if (!jobId) return res.status(400).json({ error: "jobId required" });

  const jobs = await readJson(JOBS_FILE, []);
  const j = jobs.find(x => x.id === jobId);
  if (!j) return res.status(404).json({ error: "Job not found" });

  if (j.status !== "SCHEDULED") {
    return res.status(400).json({ error: `Job is currently ${j.status}, not SCHEDULED.` });
  }

  j.status = "RUNNING";
  j.logs = j.logs || [];
  j.logs.push(`[${new Date().toLocaleTimeString()}] ⚡ Manually triggered by administrator ahead of schedule.`);
  await writeJson(JOBS_FILE, jobs);
  await recordLedgerEntry({ id: jobId, status: "RUNNING", notes: "Manually triggered early" });

  reviveJobWorker(j);
  res.json({ success: true, message: "Job launched immediately", job: j });
});

// Reschedule Existing Job
app.post("/api/transfers/reschedule", requireAdminAuth, async (req, res) => {
  const { jobId, scheduledAt } = req.body;
  if (!jobId || !scheduledAt) return res.status(400).json({ error: "jobId and scheduledAt required" });

  const targetTs = new Date(scheduledAt).getTime();
  if (isNaN(targetTs) || targetTs <= Date.now()) {
    return res.status(400).json({ error: "Scheduled time must be in the future." });
  }

  const jobs = await readJson(JOBS_FILE, []);
  const j = jobs.find(x => x.id === jobId);
  if (!j) return res.status(404).json({ error: "Job not found" });

  j.status = "SCHEDULED";
  j.scheduledAt = new Date(targetTs).toISOString();
  j.scheduledTimestamp = targetTs;
  j.logs = j.logs || [];
  j.logs.push(`[${new Date().toLocaleTimeString()}] ⏰ Rescheduled for ${new Date(targetTs).toLocaleString()}.`);
  await writeJson(JOBS_FILE, jobs);
  await recordLedgerEntry({ id: jobId, status: "SCHEDULED", notes: `Rescheduled for ${new Date(targetTs).toLocaleString()}` });

  res.json({ success: true, message: "Job rescheduled", job: j });
});

// Pause Transfer
app.post("/api/transfers/pause", requireAdminAuth, async (req, res) => {
  const { jobId } = req.body;
  if (!jobId) return res.status(400).json({ error: "jobId required" });

  const jobs = await readJson(JOBS_FILE, []);
  const j = jobs.find(x => x.id === jobId);
  if (!j) return res.status(404).json({ error: "Job not found" });

  if (j.status !== "RUNNING") {
    return res.status(400).json({ error: `Job is currently ${j.status}, cannot pause.` });
  }

  j.status = "PAUSED";
  j.logs = j.logs || [];
  j.logs.push(`[${new Date().toLocaleTimeString()}] ⏸️ Transfer pipeline paused by administrator.`);
  await writeJson(JOBS_FILE, jobs);
  await recordLedgerEntry({ id: jobId, status: "PAUSED" });

  if (activeJobs.has(jobId)) {
    activeJobs.get(jobId).paused = true;
  }

  res.json({ success: true, message: "Job paused", job: j });
});

// Resume Transfer
app.post("/api/transfers/resume", requireAdminAuth, async (req, res) => {
  const { jobId } = req.body;
  if (!jobId) return res.status(400).json({ error: "jobId required" });

  const jobs = await readJson(JOBS_FILE, []);
  const j = jobs.find(x => x.id === jobId);
  if (!j) return res.status(404).json({ error: "Job not found" });

  if (j.status !== "PAUSED") {
    return res.status(400).json({ error: `Job is currently ${j.status}, cannot resume.` });
  }

  j.status = "RUNNING";
  j.logs = j.logs || [];
  j.logs.push(`[${new Date().toLocaleTimeString()}] ▶️ Transfer pipeline resumed.`);
  await writeJson(JOBS_FILE, jobs);
  await recordLedgerEntry({ id: jobId, status: "RUNNING" });

  if (activeJobs.has(jobId)) {
    activeJobs.get(jobId).paused = false;
  } else {
    // If worker process was cleared from memory, revive it!
    reviveJobWorker(j);
  }

  res.json({ success: true, message: "Job resumed", job: j });
});

// Stop / Cancel Transfer
app.post("/api/transfers/stop", requireAdminAuth, async (req, res) => {
  const { jobId } = req.body;
  if (!jobId) return res.status(400).json({ error: "jobId required" });

  if (activeJobs.has(jobId)) {
    activeJobs.get(jobId).cancelled = true;
    activeJobs.delete(jobId);
  }

  const jobs = await readJson(JOBS_FILE, []);
  const j = jobs.find(x => x.id === jobId);
  if (j) {
    j.status = "CANCELLED";
    j.logs = j.logs || [];
    j.logs.push(`[${new Date().toLocaleTimeString()}] ⏹️ Transfer cancelled by administrator.`);
    await writeJson(JOBS_FILE, jobs);
    await recordLedgerEntry({ id: jobId, status: "STOPPED" });
    return res.json({ success: true, message: "Job cancelled" });
  }
  res.status(404).json({ error: "Job not found" });
});

// Single Transfer Execution
app.post("/api/transfers/send", requireAdminAuth, async (req, res) => {
  const { accountId, to, amount, scheduledAt } = req.body;
  const accounts = await readJson(ACCOUNTS_FILE, []);
  const acc = accounts.find(a => a.id === accountId);
  if (!acc) return res.status(404).json({ error: "Sender account not found" });

  const resolved = await resolveTargetIdAsync(to, acc.cookie);
  if (!resolved || !resolved.id) {
    return res.status(400).json({ error: `Player '${to}' could not be found.` });
  }

  const resolvedTo = resolved.id;
  const targetLabel = resolved.name ? `${resolved.name} (@${resolved.username})` : `@${resolved.username || resolvedTo}`;
  const totalNum = parseAmount(amount);
  if (!totalNum || totalNum <= 0) return res.status(400).json({ error: "Valid amount required" });
  const chunkSize = Math.min(totalNum, MAX_TRANSFER_CHUNK);
  const delayMs = 250;
  const jobId = `tx_${Date.now()}_${Math.random().toString(36).slice(7)}`;
  const totalTxs = Math.ceil(totalNum / chunkSize);

  const scheduledTs = scheduledAt ? new Date(scheduledAt).getTime() : null;
  const isScheduled = Boolean(scheduledTs && !isNaN(scheduledTs) && scheduledTs > Date.now());
  const initialStatus = isScheduled ? "SCHEDULED" : "RUNNING";
  const initialLog = isScheduled
    ? `[${new Date().toLocaleTimeString()}] ⏰ Transfer scheduled for ${new Date(scheduledTs).toLocaleString()} (₦${totalNum.toLocaleString()} to ${targetLabel})`
    : `[${new Date().toLocaleTimeString()}] Transfer initialized: ₦${totalNum.toLocaleString()} to ${targetLabel}`;

  const job = {
    id: jobId,
    type: "SINGLE",
    sender: acc.name,
    accountId: acc.id,
    target: resolvedTo,
    originalInput: to,
    targetLabel,
    total: totalNum,
    remaining: totalNum,
    chunkSize,
    totalTxs,
    txCount: 0,
    status: initialStatus,
    startTime: new Date().toISOString(),
    scheduledAt: isScheduled ? new Date(scheduledTs).toISOString() : null,
    scheduledTimestamp: isScheduled ? scheduledTs : null,
    logs: [initialLog]
  };

  const jobs = await readJson(JOBS_FILE, []);
  jobs.unshift(job);
  await writeJson(JOBS_FILE, jobs);

  // Initial ledger entry
  await recordLedgerEntry({
    id: jobId,
    timestamp: Date.now(),
    sender: acc.name,
    recipient: targetLabel,
    targetId: resolvedTo,
    amount: totalNum,
    chunkSize,
    chunksCompleted: 0,
    totalChunks: totalTxs,
    status: initialStatus,
    notes: isScheduled ? `Scheduled for ${new Date(scheduledTs).toLocaleString()}` : `Initiated transfer of ₦${totalNum.toLocaleString()}`
  });

  if (isScheduled) {
    return res.json({ success: true, scheduled: true, job });
  }

  const workerState = { cancelled: false, paused: false };
  activeJobs.set(jobId, workerState);

  // Background worker
  (async () => {
    let remaining = totalNum;
    let count = 0;

    while (remaining > 0 && !workerState.cancelled) {
      while (workerState.paused && !workerState.cancelled) {
        await sleep(1000);
      }
      if (workerState.cancelled) break;

      const sendAmount = Math.min(chunkSize, remaining);

      // Precision Millisecond Gate: Fire on exact 30.5s expiry
      await waitForPrecisionCooldown(acc.cookie, workerState);
      if (workerState.cancelled) break;

      count++;
      const r = await sendMoney(acc.cookie, resolvedTo, sendAmount, null, null, acc.pin);

      if (r.status === 200) {
        recordSuccessfulSend(acc.cookie);
        remaining -= sendAmount;
        job.remaining = remaining;
        job.txCount = count;
        job.logs.push(`[${new Date().toLocaleTimeString()}] [${count}/${totalTxs}] Sent ₦${sendAmount.toLocaleString()} ✅`);
        await writeJson(JOBS_FILE, jobs);
        await recordLedgerEntry({ id: jobId, chunksCompleted: count });
      } else if (r.status === 429) {
        count--;
        const retryWait = recordRateLimitHit(acc.cookie, r.data);
        await waitInterval(retryWait, workerState);
      } else {
        const errMsg = r.data?.error || JSON.stringify(r.data || r.error);
        job.logs.push(`[${new Date().toLocaleTimeString()}] Error ${r.status}: ${errMsg}`);
        if (r.status === 404 || (r.status === 400 && String(errMsg).includes("need"))) {
          job.status = "FAILED";
          await writeJson(JOBS_FILE, jobs);
          await recordLedgerEntry({ id: jobId, status: "FAILED", notes: `Failed: ${errMsg}` });
          activeJobs.delete(jobId);
          return;
        }
        await writeJson(JOBS_FILE, jobs);
        await sleep(5000);
      }
    }

    if (!workerState.cancelled && job.status === "RUNNING") {
      job.status = "COMPLETED";
      job.logs.push(`[${new Date().toLocaleTimeString()}] 🎉 Finished delivering ₦${totalNum.toLocaleString()} to ${targetLabel}!`);
      await recordLedgerEntry({ id: jobId, status: "COMPLETED", chunksCompleted: count });
    } else if (workerState.cancelled) {
      job.status = "CANCELLED";
      await recordLedgerEntry({ id: jobId, status: "STOPPED", chunksCompleted: count });
    }
    await writeJson(JOBS_FILE, jobs);
    activeJobs.delete(jobId);
  })();

  res.json({ success: true, job });
});

// Multi-Account Split Transfer
app.post("/api/transfers/split", requireAdminAuth, async (req, res) => {
  const { to, plans, scheduledAt } = req.body;
  if (!to || !Array.isArray(plans) || plans.length === 0) {
    return res.status(400).json({ error: "Recipient and split plans required" });
  }

  const accounts = await readJson(ACCOUNTS_FILE, []);
  const activeAcc = accounts.find(a => a.cookie) || accounts[0];

  const resolved = await resolveTargetIdAsync(to, activeAcc?.cookie);
  if (!resolved || !resolved.id) {
    return res.status(400).json({ error: `Player '${to}' could not be found.` });
  }

  const resolvedTo = resolved.id;
  const targetLabel = resolved.name ? `${resolved.name} (@${resolved.username})` : `@${resolved.username || resolvedTo}`;
  const createdJobs = [];
  const jobs = await readJson(JOBS_FILE, []);

  const scheduledTs = scheduledAt ? new Date(scheduledAt).getTime() : null;
  const isScheduled = Boolean(scheduledTs && !isNaN(scheduledTs) && scheduledTs > Date.now());
  const initialStatus = isScheduled ? "SCHEDULED" : "RUNNING";

  for (const plan of plans) {
    const acc = accounts.find(a => a.id === plan.accountId);
    if (!acc || plan.amount <= 0) continue;

    const totalNum = parseAmount(plan.amount);
    if (!totalNum || totalNum <= 0) continue;
    const chunkSize = Math.min(totalNum, MAX_TRANSFER_CHUNK);
    const delayMs = 250;
    const jobId = `split_${Date.now()}_${acc.user}_${Math.random().toString(36).slice(7)}`;
    const totalTxs = Math.ceil(totalNum / chunkSize);

    const initialLog = isScheduled
      ? `[${new Date().toLocaleTimeString()}] ⏰ Split leg scheduled for ${new Date(scheduledTs).toLocaleString()}: ${acc.name} -> ${targetLabel} (₦${totalNum.toLocaleString()})`
      : `[${new Date().toLocaleTimeString()}] Split leg started: ${acc.name} -> ${targetLabel} (₦${totalNum.toLocaleString()})`;

    const job = {
      id: jobId,
      type: "SPLIT",
      sender: acc.name,
      accountId: acc.id,
      target: resolvedTo,
      originalInput: to,
      targetLabel,
      total: totalNum,
      remaining: totalNum,
      chunkSize,
      totalTxs,
      txCount: 0,
      status: initialStatus,
      startTime: new Date().toISOString(),
      scheduledAt: isScheduled ? new Date(scheduledTs).toISOString() : null,
      scheduledTimestamp: isScheduled ? scheduledTs : null,
      logs: [initialLog]
    };

    createdJobs.push(job);
    jobs.unshift(job);

    await recordLedgerEntry({
      id: jobId,
      timestamp: Date.now(),
      sender: acc.name,
      recipient: targetLabel,
      targetId: resolvedTo,
      amount: totalNum,
      chunkSize,
      chunksCompleted: 0,
      totalChunks: totalTxs,
      status: initialStatus,
      notes: isScheduled ? `Scheduled split leg for ${new Date(scheduledTs).toLocaleString()}` : `Split transfer leg of ₦${totalNum.toLocaleString()}`
    });

    if (isScheduled) {
      continue;
    }

    const workerState = { cancelled: false, paused: false };
    activeJobs.set(jobId, workerState);

    (async () => {
      let remaining = totalNum;
      let count = 0;
      while (remaining > 0 && !workerState.cancelled) {
        while (workerState.paused && !workerState.cancelled) {
          await sleep(1000);
        }
        if (workerState.cancelled) break;

        const sendAmount = Math.min(chunkSize, remaining);

        // Precision Millisecond Gate: Fire on exact 30.5s expiry
        await waitForPrecisionCooldown(acc.cookie, workerState);
        if (workerState.cancelled) break;

        count++;
        const r = await sendMoney(acc.cookie, resolvedTo, sendAmount, null, null, acc.pin);

        if (r.status === 200) {
          recordSuccessfulSend(acc.cookie);
          remaining -= sendAmount;
          job.remaining = remaining;
          job.txCount = count;
          job.logs.push(`[${new Date().toLocaleTimeString()}] [${count}/${totalTxs}] Leg ${acc.name} sent ₦${sendAmount.toLocaleString()} ✅`);
          await writeJson(JOBS_FILE, jobs);
          await recordLedgerEntry({ id: jobId, chunksCompleted: count });
        } else if (r.status === 429) {
          count--;
          const retryWait = recordRateLimitHit(acc.cookie, r.data);
          await waitInterval(retryWait, workerState);
        } else {
          const errMsg = r.data?.error || JSON.stringify(r.data || r.error);
          job.logs.push(`[${new Date().toLocaleTimeString()}] Error ${r.status}: ${errMsg}`);
          if (r.status === 404 || (r.status === 400 && String(errMsg).includes("need"))) {
            job.status = "FAILED";
            await writeJson(JOBS_FILE, jobs);
            await recordLedgerEntry({ id: jobId, status: "FAILED" });
            activeJobs.delete(jobId);
            return;
          }
          await writeJson(JOBS_FILE, jobs);
          await sleep(5000);
        }
      }

      if (job.status === "RUNNING") {
        job.status = workerState.cancelled ? "CANCELLED" : "COMPLETED";
      }
      await recordLedgerEntry({
        id: jobId,
        status: job.status === "COMPLETED" ? "COMPLETED" : "STOPPED",
        chunksCompleted: count
      });
      await writeJson(JOBS_FILE, jobs);
      activeJobs.delete(jobId);
    })();
  }

  await writeJson(JOBS_FILE, jobs);
  res.json({ success: true, scheduled: isScheduled, jobs: createdJobs });
});

// Batch Distribution Execution
app.post("/api/transfers/batch", requireAdminAuth, async (req, res) => {
  const { accountId, recipients, amountPerUser, scheduledAt } = req.body;
  if (!Array.isArray(recipients) || recipients.length === 0) {
    return res.status(400).json({ error: "Recipients array required" });
  }

  const accounts = await readJson(ACCOUNTS_FILE, []);
  const acc = accounts.find(a => a.id === accountId);
  if (!acc) return res.status(404).json({ error: "Sender account not found" });

  const amount = parseAmount(amountPerUser);
  if (!amount || amount <= 0) {
    return res.status(400).json({ error: "Valid amount per recipient is required" });
  }

  const recipientQueue = parseBulkRecipientEntries(recipients, amount);
  if (recipientQueue.length === 0) {
    return res.status(400).json({ error: "No valid recipients found in list" });
  }

  const jobId = `batch_${Date.now()}_${Math.random().toString(36).slice(7)}`;
  const totalAmount = recipientQueue.reduce((sum, item) => sum + item.targetAmount, 0);
  const totalTxs = recipientQueue.reduce((sum, item) => sum + Math.ceil(item.targetAmount / MAX_TRANSFER_CHUNK), 0);

  const scheduledTs = scheduledAt ? new Date(scheduledAt).getTime() : null;
  const isScheduled = Boolean(scheduledTs && !isNaN(scheduledTs) && scheduledTs > Date.now());
  const initialStatus = isScheduled ? "SCHEDULED" : "RUNNING";

  const job = {
    id: jobId,
    type: "BATCH",
    sender: acc.name,
    accountId: acc.id,
    recipients: recipientQueue.map(r => r.rawInput),
    recipientQueue,
    amountPerUser: amount,
    target: `${recipientQueue.length} recipients`,
    targetLabel: `Batch (${recipientQueue.length} users)`,
    total: totalAmount,
    remaining: totalAmount,
    chunkSize: Math.min(amount, MAX_TRANSFER_CHUNK),
    totalTxs,
    txCount: 0,
    status: initialStatus,
    startTime: new Date().toISOString(),
    scheduledAt: isScheduled ? new Date(scheduledTs).toISOString() : null,
    scheduledTimestamp: isScheduled ? scheduledTs : null,
    logs: [isScheduled
      ? `[${new Date().toLocaleTimeString()}] ⏰ Batch scheduled for ${new Date(scheduledTs).toLocaleString()} (${recipientQueue.length} recipients, Total: ₦${totalAmount.toLocaleString()})`
      : `[${new Date().toLocaleTimeString()}] Batch started: ${recipientQueue.length} recipients (Total: ₦${totalAmount.toLocaleString()})`
    ]
  };

  const jobs = await readJson(JOBS_FILE, []);
  jobs.unshift(job);
  await writeJson(JOBS_FILE, jobs);

  await recordLedgerEntry({
    id: jobId,
    timestamp: Date.now(),
    sender: acc.name,
    recipient: `Batch (${recipientQueue.length} users)`,
    targetId: "BATCH",
    amount: totalAmount,
    chunkSize: Math.min(amount, MAX_TRANSFER_CHUNK),
    chunksCompleted: 0,
    totalChunks: totalTxs,
    status: initialStatus,
    notes: isScheduled ? `Scheduled batch distribution for ${new Date(scheduledTs).toLocaleString()}` : `Batch distribution of ₦${amount.toLocaleString()} default (${recipientQueue.length} users)`
  });

  if (isScheduled) {
    return res.json({ success: true, scheduled: true, job });
  }

  reviveJobWorker(job);
  res.json({ success: true, job });
});

// Official Ledger & Audit Records API
app.get("/api/admin/ledger", requireAdminAuth, async (req, res) => {
  const ledger = await readJson(LEDGER_FILE, []);

  // Calculate summary metrics
  let totalVolume = 0;
  let todayVolume = 0;
  let totalTxs = 0;
  const uniqueRecipients = new Set();
  const todayStart = new Date().setHours(0, 0, 0, 0);

  for (const item of ledger) {
    const amt = Number(item.amount) || 0;
    totalVolume += amt;
    totalTxs += (Number(item.chunksCompleted) || 1);
    if (item.targetId) uniqueRecipients.add(item.targetId);
    if (item.timestamp >= todayStart) {
      todayVolume += amt;
    }
  }

  res.json({
    records: ledger,
    metrics: {
      totalVolume,
      todayVolume,
      totalTxs,
      uniqueRecipients: uniqueRecipients.size
    }
  });
});

// -------------------------------------------------------------
// VIP Client Portal API (Multi-Tenant & Isolated)
// -------------------------------------------------------------
app.get(["/client", "/vip", "/portal", "/sprayer", "/spray"], (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const pendingTwoFactorChallenges = new Map();

// Temporarily blocked MoneySender client accounts (lowercase, no @)
const BLOCKED_CLIENT_USERNAMES = new Set([]);
function isBlockedClientUsername(username) {
  const clean = String(username || "").trim().replace(/^@/, "").toLowerCase();
  return Boolean(clean && BLOCKED_CLIENT_USERNAMES.has(clean));
}

// Client Login (Username & Password)
app.post("/api/client/login", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: "Username and password required" });

  try {
    const cleanUser = username.trim().replace(/^@/, "");
    if (isBlockedClientUsername(cleanUser)) {
      return res.status(403).json({ error: "This account is currently restricted from using MoneySender." });
    }
    const loginRes = await fetch("https://lagoslife.app/api/auth/login", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "origin": "https://lagoslife.app",
        "referer": "https://lagoslife.app/",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
      },
      body: JSON.stringify({ username: cleanUser, password })
    });

    const loginData = await loginRes.json().catch(() => ({}));

    // If account has Two-Step Login (2FA) enabled
    if (loginData.code === "two_factor" || loginData.challenge) {
      const setCookies = typeof loginRes.headers.getSetCookie === "function" ? loginRes.headers.getSetCookie() : [];
      const interimCookies = setCookies.map(c => c.split(";")[0]).join("; ");
      if (loginData.challenge) {
        pendingTwoFactorChallenges.set(loginData.challenge, {
          username: cleanUser,
          interimCookies,
          createdAt: Date.now()
        });
      }
      return res.json({
        twoFactorRequired: true,
        challenge: loginData.challenge,
        method: loginData.method || "app",
        to: loginData.to || null,
        error: loginData.error || "Two-step login code required"
      });
    }

    if (!loginRes.ok) {
      return res.status(loginRes.status).json({ error: loginData.error || "Login rejected by LagosLife. Check credentials." });
    }

    const setCookies = typeof loginRes.headers.getSetCookie === "function" ? loginRes.headers.getSetCookie() : [];
    const cookieStr = setCookies.map(c => c.split(";")[0]).join("; ");
    if (!cookieStr) {
      return res.status(401).json({ error: "No session cookies received" });
    }

    const authRes = await fetch("https://lagoslife.app/api/auth/me", {
      headers: { "cookie": cookieStr, "user-agent": "Mozilla/5.0" }
    });
    const authData = await authRes.json().catch(() => ({}));
    const user = authData.user || {};

    const live = await fetchAccountData(cookieStr);
    const token = "vip_" + crypto.randomUUID().replace(/-/g, "");

    const clientData = {
      token,
      account: {
        uid: user.id || "client",
        user: user.username || cleanUser,
        name: user.name || user.username || cleanUser,
        money: live.ok ? live.money : 0,
        cookie: cookieStr
      },
      jobs: []
    };

    clientSessions.set(token, clientData);
    saveClientSession(token, clientData).catch(() => { });
    res.json({ success: true, token, account: clientData.account });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Complete Two-Step (2FA) Login
app.post("/api/client/2fa", async (req, res) => {
  const { challenge, code } = req.body;
  if (!challenge || !code) return res.status(400).json({ error: "Challenge and 6-digit code required" });

  try {
    const pending = pendingTwoFactorChallenges.get(challenge);
    const headers = {
      "accept": "application/json",
      "content-type": "application/json",
      "origin": "https://lagoslife.app",
      "referer": "https://lagoslife.app/",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
    };
    if (pending?.interimCookies) {
      headers["cookie"] = pending.interimCookies;
    }

    const twoFaRes = await fetch("https://lagoslife.app/api/auth/2fa", {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "login", challenge, code: String(code).trim().toUpperCase() })
    });

    const twoFaData = await twoFaRes.json().catch(() => ({}));
    if (!twoFaRes.ok) {
      return res.status(twoFaRes.status).json({ error: twoFaData.error || "Invalid 2FA code" });
    }

    const newCookies = (typeof twoFaRes.headers.getSetCookie === "function" ? twoFaRes.headers.getSetCookie() : [])
      .map(c => c.split(";")[0]);
    const interimList = pending?.interimCookies ? pending.interimCookies.split("; ").filter(Boolean) : [];
    const cookieMap = new Map();
    for (const c of [...interimList, ...newCookies]) {
      const idx = c.indexOf("=");
      if (idx !== -1) {
        cookieMap.set(c.slice(0, idx).trim(), c.slice(idx + 1).trim());
      }
    }
    const cookieStr = Array.from(cookieMap.entries()).map(([k, v]) => `${k}=${v}`).join("; ");

    if (!cookieStr) {
      return res.status(401).json({ error: "No session cookies received from 2FA" });
    }

    pendingTwoFactorChallenges.delete(challenge);

    const authRes = await fetch("https://lagoslife.app/api/auth/me", {
      headers: { "cookie": cookieStr, "user-agent": "Mozilla/5.0" }
    });
    const authData = await authRes.json().catch(() => ({}));
    const user = authData.user || {};

    const live = await fetchAccountData(cookieStr);
    const token = "vip_" + crypto.randomUUID().replace(/-/g, "");

    const clientData = {
      token,
      account: {
        uid: user.id || "client",
        user: user.username || pending?.username || "client",
        name: user.name || user.username || pending?.username || "VIP Client",
        money: live.ok ? live.money : 0,
        cookie: cookieStr
      },
      jobs: []
    };

    clientSessions.set(token, clientData);
    saveClientSession(token, clientData).catch(() => { });
    res.json({ success: true, token, account: clientData.account });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Re-send Two-Step (2FA) Code (if email method)
app.post("/api/client/2fa/resend", async (req, res) => {
  const { challenge } = req.body;
  if (!challenge) return res.status(400).json({ error: "Challenge required" });

  try {
    const resendRes = await fetch("https://lagoslife.app/api/auth/2fa", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "origin": "https://lagoslife.app",
        "referer": "https://lagoslife.app/",
        "user-agent": "Mozilla/5.0"
      },
      body: JSON.stringify({ action: "send", challenge })
    });
    const data = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok) {
      return res.status(resendRes.status).json({ error: data.error || "Failed to resend code" });
    }
    res.json({ success: true, to: data.to });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Client Cookie Import
app.post("/api/client/import-cookie", async (req, res) => {
  const { cookie } = req.body;
  if (!cookie) return res.status(400).json({ error: "Cookie string required" });

  try {
    const cleanCookie = cookie.trim();
    const authRes = await fetch("https://lagoslife.app/api/auth/me", {
      headers: { "cookie": cleanCookie, "user-agent": "Mozilla/5.0" }
    });
    const authData = await authRes.json().catch(() => ({}));
    if (!authData.user) {
      return res.status(401).json({ error: "Invalid or expired LagosLife session cookie" });
    }
    if (isBlockedClientUsername(authData.user.username)) {
      return res.status(403).json({ error: "This account is currently restricted from using MoneySender." });
    }

    const live = await fetchAccountData(cleanCookie);
    const user = authData.user;
    const token = "vip_" + crypto.randomUUID().replace(/-/g, "");

    const clientData = {
      token,
      account: {
        uid: user.id,
        user: user.username,
        name: user.name || user.username,
        money: live.ok ? live.money : 0,
        cookie: cleanCookie
      },
      jobs: []
    };

    clientSessions.set(token, clientData);
    saveClientSession(token, clientData).catch(() => { });
    res.json({ success: true, token, account: clientData.account });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function resolveClientSession(req) {
  const token = req.headers["x-client-token"] || req.query.token;
  if (!token) return null;
  if (clientSessions.has(token)) {
    const sess = clientSessions.get(token);
    if (isBlockedClientUsername(sess?.account?.user)) {
      clientSessions.delete(token);
      if (typeof deleteClientSession === "function") deleteClientSession(token).catch(() => { });
      return null;
    }
    return { token, session: sess };
  }
  const loaded = await loadClientSession(token).catch(() => null);
  if (!loaded || !loaded.account) return null;
  if (isBlockedClientUsername(loaded.account.user)) {
    if (typeof deleteClientSession === "function") deleteClientSession(token).catch(() => { });
    return null;
  }
  const restored = { account: loaded.account, jobs: [] };
  clientSessions.set(token, restored);
  return { token, session: restored };
}

async function findClientJobForUser(session, jobId) {
  if (!session || !jobId) return null;
  let job = session.jobs.find(j => j.id === jobId);
  if (job) return job;

  const uname = String(session.account?.user || "").trim().toLowerCase().replace(/^@/, "");
  if (uname) {
    for (const s of clientSessions.values()) {
      const sUser = String(s?.account?.user || "").trim().toLowerCase().replace(/^@/, "");
      if (sUser === uname && Array.isArray(s.jobs)) {
        const match = s.jobs.find(j => j.id === jobId);
        if (match) {
          session.jobs.unshift(match);
          return match;
        }
      }
    }
    try {
      const hist = await listUserHistory(uname, 50);
      const saved = (hist?.jobs || []).find(j => j && j.id === jobId);
      if (saved) {
        session.jobs.unshift(saved);
        return saved;
      }
    } catch { }
  }
  return null;
}

// Client Status
app.get("/api/client/status", async (req, res) => {
  const resolved = await resolveClientSession(req);
  if (!resolved) {
    return res.status(401).json({ error: "Unauthenticated" });
  }
  const session = resolved.session;

  // Background balance sync (throttled to 10s to keep event loop and socket channels 100% free for transfers)
  const now = Date.now();
  if (!session.lastBalanceSync || (now - session.lastBalanceSync > 10000)) {
    session.lastBalanceSync = now;
    fetchAccountData(session.account.cookie).then(live => {
      if (live.ok) session.account.money = live.money;
    }).catch(() => { });
  }

  let mergedJobs = [...session.jobs];
  try {
    const [histData, history] = await Promise.all([
      listUserHistory(session.account.user, 25),
      getReceiptsBySender(session.account.uid, session.account.user, 25)
    ]);
    const activeIds = new Set(mergedJobs.map(j => j.id));
    for (const savedJob of histData.jobs || []) {
      if (savedJob?.id && !activeIds.has(savedJob.id)) {
        activeIds.add(savedJob.id);
        mergedJobs.push(savedJob);
      }
    }
    for (const h of history) {
      if (!activeIds.has(h.job_id)) {
        const total = Number(h.total_amount || 0);
        const delivered = Number(h.delivered_amount || 0);
        mergedJobs.push({
          id: h.job_id,
          receiptId: h.receipt_id,
          type: h.job_type || "single",
          sender: h.sender_name || h.sender_user,
          target: h.target_id,
          targetLabel: h.target_label || `@${h.target_user || "recipient"}`,
          total,
          remaining: Math.max(0, total - delivered),
          txCount: Number(h.tx_count || 0),
          totalTxs: Number(h.total_txs || 1),
          status: h.status || "COMPLETED",
          verifiedDebit: Boolean(h.verified_debit),
          startedAt: h.started_at ? Number(h.started_at) : null,
          finishedAt: h.finished_at ? Number(h.finished_at) : null,
          fromHistory: true,
          logs: [`Saved in transfer history (${h.receipt_id})`]
        });
      }
    }
  } catch { }

  res.json({ account: session.account, jobs: mergedJobs });
});

function makeReceiptId() {
  const d = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  return `MS-${d}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function persistClientJob(job, session) {
  if (!job || !session?.account) return;
  upsertClientJob(session.account.user, job).catch(() => { });
  if (!job.receiptId) return;
  const total = Number(job.total || 0);
  const delivered = Math.max(0, total - Number(job.remaining || 0));
  upsertReceipt({
    receiptId: job.receiptId,
    jobId: job.id,
    senderUid: session.account.uid,
    senderUser: session.account.user,
    senderName: session.account.name,
    targetId: job.target,
    targetUser: job.originalInput || job.target,
    targetLabel: job.targetLabel || job.target,
    jobType: job.type || "single",
    totalAmount: total,
    deliveredAmount: delivered,
    txCount: job.txCount || 0,
    totalTxs: job.totalTxs || 1,
    status: job.status || "RUNNING",
    verifiedDebit: Boolean(job.verifiedDebit),
    startedAt: job.startedAt || Date.now(),
    finishedAt: job.finishedAt || null
  }).catch(() => { });
}

async function tryAutoResolve2fa(job, session, workerState, triggeredAt = Date.now()) {
  if (!job || !session?.account?.cookie || workerState?.cancelled) return false;
  try {
    const req2fa = await fetch("https://lagoslife.app/api/auth/2fa", {
      method: "POST",
      headers: {
        cookie: session.account.cookie,
        "content-type": "application/json",
        accept: "application/json",
        origin: "https://lagoslife.app",
        referer: "https://lagoslife.app/",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
      },
      body: JSON.stringify({ action: "send" })
    });
    const req2faData = await req2fa.json().catch(() => ({}));
    job.logs.push(`[${new Date().toLocaleTimeString()}] 📧 Auto-requested 2FA email (${req2fa.status}${req2faData.to ? ` → ${req2faData.to}` : ""})`);
  } catch (e) {
    job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Auto-request 2FA email error: ${e.message}`);
  }

  let autoCode = null;
  const ownerAcct = String(process.env.GMAIL_OWNER_ACCOUNT || "milespete").toLowerCase();
  const hasSessionImap = Boolean(session.account.gmailUser && session.account.gmailAppPass);
  const useEnvImap =
    !hasSessionImap &&
    Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) &&
    String(session.account.user || "").toLowerCase() === ownerAcct;
  const imapUser = hasSessionImap ? session.account.gmailUser : (useEnvImap ? process.env.GMAIL_USER : null);
  const imapPass = hasSessionImap ? session.account.gmailAppPass : (useEnvImap ? process.env.GMAIL_APP_PASSWORD : null);
  let loggedImapErr = false;

  for (let w = 0; w < 22 && !workerState.cancelled; w++) {
    if (!hasSessionImap && process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD && w % 2 === 0) {
      await syncSharedGmailInboxToAuto2fa().catch(() => { });
    }
    const fresh = await getFresh2faCode(session.account.user, triggeredAt).catch(() => null);
    if (fresh?.code) {
      autoCode = fresh.code;
      break;
    }
    if (imapUser && imapPass && w % 2 === 1) {
      try {
        const imapCode = await fetchLatestGmail2faCode({
          user: imapUser,
          pass: imapPass,
          minTimestampMs: triggeredAt - 30000
        });
        if (imapCode) {
          autoCode = imapCode;
          break;
        }
      } catch (imapErr) {
        if (!loggedImapErr) {
          loggedImapErr = true;
          job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Gmail IMAP check error: ${imapErr.message}`);
        }
      }
    }
    await sleep(2000);
  }

  if (workerState.cancelled || !autoCode) return false;

  await mark2faCodeUsed(session.account.user).catch(() => { });
  try {
    const stepRes = await fetch("https://lagoslife.app/api/auth/2fa", {
      method: "POST",
      headers: {
        cookie: session.account.cookie,
        "content-type": "application/json",
        accept: "application/json",
        origin: "https://lagoslife.app",
        referer: "https://lagoslife.app/",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
      },
      body: JSON.stringify({ action: "step", code: autoCode })
    });
    const stepData = await stepRes.json().catch(() => ({}));
    if (stepRes.ok) {
      const newCookies = (typeof stepRes.headers.getSetCookie === "function" ? stepRes.headers.getSetCookie() : [])
        .map(c => c.split(";")[0]);
      if (newCookies.length) {
        session.account.cookie = mergeCookies(session.account.cookie, newCookies);
      }
      job.twoStepCode = autoCode;
      session.account.twoStepCode = autoCode;
      job.status = "RUNNING";
      job.needsTwoStep = false;
      job.logs.push(`[${new Date().toLocaleTimeString()}] ✅ Auto-2FA code (${autoCode}) verified & session elevated! Resuming...`);
      upsertClientJob(session.account.user, job).catch(() => { });
      return true;
    }
    job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Auto-2FA step rejected (${stepRes.status}): ${stepData.error || "invalid"}`);
  } catch (stepErr) {
    job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Auto-2FA step error: ${stepErr.message}`);
  }
  return false;
}

// Client Transfer Worker Function
function recordJobChunkTiming(job) {
  const now = Date.now();
  if (job._lastChunkAt) {
    const dt = Math.min(Math.max(now - job._lastChunkAt, 150), 15000);
    job.avgChunkMs = job.avgChunkMs ? Math.round(job.avgChunkMs * 0.7 + dt * 0.3) : dt;
  }
  job._lastChunkAt = now;
  const remTxs = Math.max(0, (job.totalTxs || 1) - (job.txCount || 0));
  const perTxMs = job.avgChunkMs || ((job.delayMs || 250) + 450);
  job.estimatedRemainingMs = remTxs * perTxMs;
  job.estimatedFinishAt = remTxs > 0 ? now + job.estimatedRemainingMs : now;
}

function runClientWorker(job, session) {
  if (activeJobs.has(job.id)) {
    return;
  }
  const workerState = { cancelled: false, paused: false };
  activeJobs.set(job.id, workerState);
  job.startedAt = job.startedAt || Date.now();
  job._lastChunkAt = Date.now();
  const initRemTxs = Math.max(0, (job.totalTxs || 1) - (job.txCount || 0));
  job.estimatedRemainingMs = initRemTxs * (job.avgChunkMs || ((job.delayMs || 250) + 450));
  job.estimatedFinishAt = Date.now() + job.estimatedRemainingMs;

  (async () => {
    try {
      if (job.type === "batch" || job.type === "BATCH") {
        const defaultAmt = parseAmount(job.amountPerUser || job.chunkSize) || MAX_TRANSFER_CHUNK;
        if (!Array.isArray(job.recipientQueue) || job.recipientQueue.length === 0) {
          job.recipientQueue = parseBulkRecipientEntries(job.recipients || [], defaultAmt);
        }
        const queue = job.recipientQueue;
        const maxChunk = MAX_TRANSFER_CHUNK;
        const delayMs = job.delayMs || 400;

        for (let i = 0; i < queue.length; i++) {
          const entry = queue[i];
          if (!entry || entry.completed || entry.remaining <= 0) continue;

          while (workerState.paused && !workerState.cancelled) {
            await sleep(1000);
          }
          if (workerState.cancelled) break;

          let resolved = entry.resolvedId
            ? { id: entry.resolvedId, username: entry.resolvedUsername || entry.rawInput }
            : null;

          if (!resolved) {
            resolved = await resolveTargetIdAsync(entry.rawInput, session.account.cookie);
            if (!resolved || !resolved.id) {
              entry.completed = true;
              entry.remaining = 0;
              job.remaining = queue.reduce((sum, item) => sum + (item.completed ? 0 : Math.max(0, item.remaining || 0)), 0);
              job.logs.push(`⚠️ Skipped unknown player: ${entry.rawInput}`);
              continue;
            }
            entry.resolvedId = resolved.id;
            entry.resolvedUsername = resolved.username;
          }

          const senderUser = (session.account.user || "").toLowerCase().replace(/^@/, "");
          const targetUserLower = (resolved.username || "").toLowerCase().replace(/^@/, "");
          if (resolved.id === session.account.uid || (targetUserLower && targetUserLower === senderUser)) {
            entry.completed = true;
            entry.remaining = 0;
            job.remaining = queue.reduce((sum, item) => sum + (item.completed ? 0 : Math.max(0, item.remaining || 0)), 0);
            job.logs.push(`⚠️ Skipped self-transfer (@${resolved.username})`);
            continue;
          }

          if ((entry.sent || 0) === 0) {
            job.logs.push(`[${new Date().toLocaleTimeString()}] 🚀 Commencing delivery to @${resolved.username} (${i + 1}/${queue.length}) — Target: ₦${entry.targetAmount.toLocaleString()}`);
          } else {
            job.logs.push(`[${new Date().toLocaleTimeString()}] ▶️ Resuming delivery to @${resolved.username} (${i + 1}/${queue.length}) — Remaining: ₦${entry.remaining.toLocaleString()} of ₦${entry.targetAmount.toLocaleString()}`);
          }

          const userTotalChunks = Math.ceil(entry.targetAmount / maxChunk);

          while (entry.remaining > 0 && !workerState.cancelled) {
            while (workerState.paused && !workerState.cancelled) {
              await sleep(1000);
            }
            if (workerState.cancelled) break;

            const sendAmt = Math.min(maxChunk, entry.remaining);
            let sendSuccess = false;
            let attempts = 0;

            while (!sendSuccess && !workerState.cancelled) {
              while (workerState.paused && !workerState.cancelled) {
                await sleep(1000);
              }
              if (workerState.cancelled) break;

              attempts++;
              const effectivePin = job.pin || session.account.pin || null;
              const effectiveCode = job.twoStepCode || session.account.twoStepCode || null;

              // Precision Millisecond Gate: Fire on exact 30.5s expiry
              await waitForPrecisionCooldown(session.account.cookie, workerState);
              if (workerState.cancelled) break;
              if (workerState.paused) continue;

              const r = await sendMoney(session.account.cookie, resolved.id, sendAmt, null, effectiveCode, effectivePin);

              if (r.status === 200) {
                recordSuccessfulSend(session.account.cookie);
                sendSuccess = true;
                if (effectivePin) {
                  session.account.pin = effectivePin;
                  job.pin = effectivePin;
                }
                if (effectiveCode) {
                  session.account.twoStepCode = effectiveCode;
                  job.twoStepCode = effectiveCode;
                }
                entry.remaining = Math.max(0, entry.remaining - sendAmt);
                entry.sent = (entry.sent || 0) + sendAmt;
                entry.txCount = (entry.txCount || 0) + 1;
                if (entry.remaining <= 0) {
                  entry.completed = true;
                }

                job.remaining = queue.reduce((sum, item) => sum + (item.completed ? 0 : Math.max(0, item.remaining || 0)), 0);
                job.txCount = (job.txCount || 0) + 1;
                recordJobChunkTiming(job);

                const chunkLabel = userTotalChunks > 1 ? ` (chunk ${entry.txCount}/${userTotalChunks})` : "";
                job.logs.push(`[${new Date().toLocaleTimeString()}] [${i + 1}/${queue.length}] Sent ₦${sendAmt.toLocaleString()} to @${resolved.username}${chunkLabel} ✅`);
              } else if (r.status === 429) {
                const retryWait = recordRateLimitHit(session.account.cookie, r.data);
                await waitInterval(retryWait, workerState);
              } else {
                const errMsg = r.data?.error || r.data?.message || JSON.stringify(r.data || r.error || `HTTP ${r.status}`);
                job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Notice (${r.status || 'Network'}): ${errMsg}`);

                const errLower = String(errMsg).toLowerCase();
                if (errLower.includes("pin") || errLower.includes("passcode")) {
                  job.status = "PAUSED";
                  job.needsTwoStep = true;
                  job.twoStepType = "pin";
                  if (errLower.includes("incorrect") || errLower.includes("invalid") || errLower.includes("wrong")) {
                    job.pin = null;
                    session.account.pin = null;
                  }
                  job.logs.push(`[${new Date().toLocaleTimeString()}] 🛡️ Transaction PIN required: "${errMsg}". Enter your PIN above to resume.`);
                  activeJobs.delete(job.id);
                  return;
                }

                if (errLower.includes("two-step") || errLower.includes("two step") || errLower.includes("twofactor") || errLower.includes("two factor") || errLower.includes("2fa") || errLower.includes("verification") || errLower.includes("challenge") || errLower.includes("code required")) {
                  // Auto-2FA: trigger email code & poll webhook before falling back to manual pause
                  const triggeredAt = Date.now() - 2000;
                  job.status = "WAITING_2FA";
                  job.logs.push(`[${new Date().toLocaleTimeString()}] 🔐 Step-up 2FA triggered — auto-requesting email code & checking Auto-2FA inbox...`);
                  upsertClientJob(session.account.user, job).catch(() => { });

                  if (await tryAutoResolve2fa(job, session, workerState, triggeredAt)) {
                    continue;
                  }

                  job.status = "PAUSED";
                  job.needsTwoStep = true;
                  job.twoStepType = "2fa";
                  job.twoStepCode = null;
                  session.account.twoStepCode = null;
                  job.logs.push(`[${new Date().toLocaleTimeString()}] 🛡️ Two-step 2FA required: "${errMsg}". Enter your 6-digit 2FA code above (or enable Auto-2FA) to resume.`);
                  upsertClientJob(session.account.user, job).catch(() => { });
                  activeJobs.delete(job.id);
                  return;
                }

                if (errLower.includes("100,000,000,000") || errLower.includes("at a time")) {
                  job.chunkSize = MAX_TRANSFER_CHUNK;
                  job.logs.push(`[${new Date().toLocaleTimeString()}] 🔄 Automatically adjusted chunk to ₦1T. Retrying next chunk immediately...`);
                  break;
                }

                if (errLower.includes("need") || errLower.includes("money") || errLower.includes("balance") || errLower.includes("insufficient")) {
                  job.logs.push(`[${new Date().toLocaleTimeString()}] 🛑 Insufficient treasury balance. Transfer paused.`);
                  job.status = "PAUSED";
                  activeJobs.delete(job.id);
                  return;
                }

                if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 404) {
                  job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Notice from server (${r.status}): ${errMsg}`);
                  job.status = "PAUSED";
                  activeJobs.delete(job.id);
                  return;
                }

                const backoffSec = Math.min(10 + attempts * 5, 45);
                job.logs.push(`[${new Date().toLocaleTimeString()}] 🔄 Retrying chunk to @${resolved.username} in ${backoffSec}s (attempt ${attempts}) to see transfer through...`);
                let cd = 0;
                while (cd < backoffSec * 1000 && !workerState.cancelled && !workerState.paused) {
                  await sleep(1000);
                  cd += 1000;
                }
              }
            }
          }

          if (entry.remaining === 0) {
            const nextMsg = i < queue.length - 1 ? `Moving to next account (${i + 2}/${queue.length})...` : "All accounts in bulk queue finished!";
            job.logs.push(`[${new Date().toLocaleTimeString()}] 🎯 Completed all transfers to @${resolved.username} (₦${entry.sent.toLocaleString()})! ${nextMsg}`);
          }
        }
      } else if (job.type === "spray" || job.type === "SPRAY") {
        const delayMs = job.delayMs || 350;
        let totalSprays = job.totalTxs || 100;
        const stackObj = resolveSprayStack(job.stackId || job.stackValue || job.chunkSize || 1000000000);
        const stackId = stackObj.id;
        const numStack = stackObj.amount;
        let count = job.txCount || 0;
        const hasQueue = Array.isArray(job.targets) && job.targets.length > 0;

        while (count < totalSprays && !workerState.cancelled) {
          if (hasQueue && job.targets.length === 0) break;
          while (workerState.paused && !workerState.cancelled) {
            await sleep(500);
          }
          if (workerState.cancelled) break;

          const activeTarget = hasQueue
            ? job.targets[(job.targetIndex || 0) % job.targets.length]
            : { id: job.target, username: (job.targetLabel || "").replace(/^💸\s*@?/, "") || job.target };

          let spraySuccess = false;
          let skippedTarget = false;
          let attempts = 0;

          while (!spraySuccess && !skippedTarget && !workerState.cancelled) {
            while (workerState.paused && !workerState.cancelled) {
              await sleep(500);
            }
            if (workerState.cancelled) break;

            attempts++;
            const effectivePin = job.pin || session.account.pin || null;

            const payload = job.rawPayload
              ? {
                ...job.rawPayload,
                stack: resolveSprayStack(job.rawPayload.stack || stackId).id,
                ...(effectivePin ? { pin: String(effectivePin).trim() } : {})
              }
              : {
                ...(job.partyKind === "venue" ? { at: job.hostOrVenue } : { host: job.hostId }),
                to: activeTarget.id,
                stack: stackId,
                ...(effectivePin ? { pin: String(effectivePin).trim() } : {})
              };

            let r;
            try {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 12000);
              const res = await fetch("https://lagoslife.app/api/spray/party", {
                method: "POST",
                headers: {
                  cookie: session.account.cookie,
                  "content-type": "application/json",
                  accept: "*/*",
                  origin: "https://lagoslife.app",
                  referer: "https://lagoslife.app/",
                  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
                },
                body: JSON.stringify(payload),
                signal: controller.signal
              });
              clearTimeout(timer);
              const data = await res.json().catch(() => ({}));
              r = { status: res.status, data };
            } catch (netErr) {
              r = { status: 0, error: netErr.message };
            }

            if (r.status === 200) {
              spraySuccess = true;
              if (effectivePin) {
                session.account.pin = effectivePin;
                job.pin = effectivePin;
              }
              count++;
              job.txCount = count;
              recordJobChunkTiming(job);
              const actualAmount = Number(r.data?.amount) || numStack;
              job.remaining = Math.max(0, job.total - count * actualAmount);
              const targetDisp = activeTarget.username ? `@${activeTarget.username.replace(/^@/, "")}` : activeTarget.id;
              job.logs.push(`[${new Date().toLocaleTimeString()}] [${count}/${totalSprays}] 💸 Sprayed ₦${actualAmount.toLocaleString()} (${stackObj.label}) on ${targetDisp} ✅`);
              if (hasQueue) {
                if (job.bulkMode === "per_person") {
                  job.currentTargetSprays = (job.currentTargetSprays || 0) + 1;
                  if (job.currentTargetSprays >= (job.perPersonCount || 1)) {
                    job.targetIndex = (job.targetIndex || 0) + 1;
                    job.currentTargetSprays = 0;
                  }
                } else {
                  job.targetIndex = (job.targetIndex || 0) + 1;
                }
              }
              if (count < totalSprays && !workerState.cancelled) {
                await waitInterval(delayMs, workerState);
              }
            } else if (r.status === 429) {
              const retryWait = Math.max(800, Math.min(Number(r.data?.retryIn) || 1200, 5000));
              job.logs.push(`[${new Date().toLocaleTimeString()}] ⏳ Spray cooldown (429). Retrying in ${(retryWait / 1000).toFixed(1)}s...`);
              await sleep(retryWait);
            } else {
              const errMsg = r.data?.error || r.data?.message || JSON.stringify(r.data || r.error || `HTTP ${r.status}`);
              const errCode = String(r.data?.code || "").toLowerCase();
              job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Spray notice (${r.status || "Network"}): ${errMsg}`);
              const errLower = String(errMsg).toLowerCase();

              if (errCode === "pin" || errCode === "pin_wrong" || errCode === "pin_setup" || errLower.includes("pin") || errLower.includes("passcode")) {
                job.status = "PAUSED";
                job.needsTwoStep = true;
                job.twoStepType = "pin";
                if (errCode === "pin_wrong" || errLower.includes("incorrect") || errLower.includes("invalid") || errLower.includes("wrong")) {
                  job.pin = null;
                  session.account.pin = null;
                }
                job.logs.push(`[${new Date().toLocaleTimeString()}] 🛡️ Transaction PIN required: "${errMsg}". Enter your PIN on the card to resume spraying.`);
                activeJobs.delete(job.id);
                return;
              }

              if (errLower.includes("two-step") || errLower.includes("two step") || errLower.includes("2fa") || errLower.includes("verification") || errLower.includes("code required")) {
                job.status = "PAUSED";
                job.needsTwoStep = true;
                job.twoStepType = "2fa";
                job.twoStepCode = null;
                session.account.twoStepCode = null;
                job.logs.push(`[${new Date().toLocaleTimeString()}] 🛡️ Two-step 2FA required: "${errMsg}". Enter your 6-digit 2FA code to resume spraying.`);
                activeJobs.delete(job.id);
                return;
              }

              if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 404 || r.status === 409) {
                const isTargetAbsent =
                  hasQueue &&
                  !errLower.includes("you're not at") &&
                  !errLower.includes("hasn't let you in") &&
                  !errLower.includes("log in") &&
                  !errLower.includes("not started") &&
                  (errLower.includes("not at") ||
                    errLower.includes("not in") ||
                    errLower.includes("not here") ||
                    errLower.includes("not found") ||
                    errLower.includes("yourself") ||
                    errLower.includes("cannot spray"));

                if (isTargetAbsent) {
                  const idxToRemove = (job.targetIndex || 0) % job.targets.length;
                  job.targets.splice(idxToRemove, 1);
                  if (job.targets.length > 0) {
                    job.targetIndex = idxToRemove % job.targets.length;
                  } else {
                    job.targetIndex = 0;
                  }
                  if (job.bulkMode === "per_person") {
                    const skippedRemainder = Math.max(0, (job.perPersonCount || 1) - (job.currentTargetSprays || 0));
                    totalSprays = Math.max(count, totalSprays - skippedRemainder);
                    job.totalTxs = totalSprays;
                    job.total = totalSprays * numStack;
                    job.remaining = Math.max(0, job.total - count * numStack);
                    job.currentTargetSprays = 0;
                  }
                  job.logs.push(`[${new Date().toLocaleTimeString()}] ⏭️ Skipped @${activeTarget.username || activeTarget.id} (${errMsg}). Moving to next person in queue...`);
                  skippedTarget = true;
                  break;
                }

                if (attempts === 1) {
                  // Auto-recover: try knocking/entering house or switching to event venue if hosted at a venue
                  const evList = await fetchActiveEventsList(session.account.cookie);
                  const matchEv = evList.find((ev) =>
                    ev.code === job.eventCode ||
                    ev.host?.id === job.hostId ||
                    ev.cohost?.id === job.hostId ||
                    ev.host?.id === activeTarget.id ||
                    ev.cohost?.id === activeTarget.id
                  );
                  if (matchEv && matchEv.partyKind === "venue" && job.partyKind !== "venue") {
                    job.partyKind = "venue";
                    job.hostOrVenue = matchEv.place;
                    job.eventCode = matchEv.code;
                    job.logs.push(`[${new Date().toLocaleTimeString()}] 🔄 Auto-switched to Venue "${matchEv.placeLabel}" (${matchEv.place}) for event "${matchEv.title}"...`);
                  }
                  await ensureInPartyOrVenue(session.account.cookie, {
                    partyKind: job.partyKind,
                    hostId: job.hostId,
                    venueId: job.hostOrVenue,
                    eventCode: job.eventCode || matchEv?.code || null
                  });
                  await sleep(400);
                  continue;
                }
                job.logs.push(`[${new Date().toLocaleTimeString()}] ⏸️ Spray paused (${r.status}): ${errMsg}. Make sure the party/event has started & you are inside, then tap Resume.`);
                job.status = "PAUSED";
                activeJobs.delete(job.id);
                return;
              }

              const backoffSec = Math.min(3 + attempts * 2, 15);
              job.logs.push(`[${new Date().toLocaleTimeString()}] 🔄 Retrying spray in ${backoffSec}s...`);
              await sleep(backoffSec * 1000);
            }
          }
        }
      } else {
        const delayMs = job.delayMs || 400;
        job.chunkSize = Math.min(job.chunkSize || MAX_TRANSFER_CHUNK, MAX_TRANSFER_CHUNK);
        job.totalTxs = Math.ceil(job.total / job.chunkSize);
        let remaining = job.remaining;
        let count = job.txCount || 0;

        while (remaining > 0 && !workerState.cancelled) {
          while (workerState.paused && !workerState.cancelled) {
            await sleep(1000);
          }
          if (workerState.cancelled) break;

          const sendAmt = Math.min(job.chunkSize, remaining, MAX_TRANSFER_CHUNK);
          let sendSuccess = false;
          let attempts = 0;

          while (!sendSuccess && !workerState.cancelled) {
            while (workerState.paused && !workerState.cancelled) {
              await sleep(1000);
            }
            if (workerState.cancelled) break;

            attempts++;
            const effectivePin = job.pin || session.account.pin || null;
            const effectiveCode = job.twoStepCode || session.account.twoStepCode || null;

            // Precision Millisecond Gate: Fire on exact 30.5s expiry
            await waitForPrecisionCooldown(session.account.cookie, workerState);
            if (workerState.cancelled) break;
            if (workerState.paused) continue;

            const r = await sendMoney(session.account.cookie, job.target, sendAmt, null, effectiveCode, effectivePin);

            if (r.status === 200) {
              recordSuccessfulSend(session.account.cookie);
              sendSuccess = true;
              if (effectivePin) {
                session.account.pin = effectivePin;
                job.pin = effectivePin;
              }
              if (effectiveCode) {
                session.account.twoStepCode = effectiveCode;
                job.twoStepCode = effectiveCode;
              }
              remaining -= sendAmt;
              job.remaining = remaining;
              count++;
              job.txCount = count;
              recordJobChunkTiming(job);
              job.logs.push(`[${new Date().toLocaleTimeString()}] [${count}/${job.totalTxs}] Sent ₦${sendAmt.toLocaleString()} ✅`);
            } else if (r.status === 429) {
              const retryWait = recordRateLimitHit(session.account.cookie, r.data);
              await waitInterval(retryWait, workerState);
            } else {
              const errMsg = r.data?.error || r.data?.message || JSON.stringify(r.data || r.error || `HTTP ${r.status}`);
              job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Notice (${r.status || 'Network'}): ${errMsg}`);

              const errLower = String(errMsg).toLowerCase();
              if (errLower.includes("pin") || errLower.includes("passcode")) {
                job.status = "PAUSED";
                job.needsTwoStep = true;
                job.twoStepType = "pin";
                if (errLower.includes("incorrect") || errLower.includes("invalid") || errLower.includes("wrong")) {
                  job.pin = null;
                  session.account.pin = null;
                }
                job.logs.push(`[${new Date().toLocaleTimeString()}] 🛡️ Transaction PIN required: "${errMsg}". Enter your PIN above to resume.`);
                activeJobs.delete(job.id);
                return;
              }

              if (errLower.includes("two-step") || errLower.includes("two step") || errLower.includes("twofactor") || errLower.includes("two factor") || errLower.includes("2fa") || errLower.includes("verification") || errLower.includes("challenge") || errLower.includes("code required")) {
                const triggeredAt = Date.now();
                job.status = "WAITING_2FA";
                job.logs.push(`[${new Date().toLocaleTimeString()}] 🔐 Step-up 2FA triggered — auto-requesting email code & checking Auto-2FA inbox...`);
                upsertClientJob(session.account.user, job).catch(() => { });

                if (await tryAutoResolve2fa(job, session, workerState, triggeredAt)) {
                  continue;
                }

                job.status = "PAUSED";
                job.needsTwoStep = true;
                job.twoStepType = "2fa";
                job.twoStepCode = null;
                session.account.twoStepCode = null;
                job.logs.push(`[${new Date().toLocaleTimeString()}] 🛡️ Two-step 2FA required: "${errMsg}". Enter your 6-digit 2FA code above (or enable Auto-2FA) to resume.`);
                upsertClientJob(session.account.user, job).catch(() => { });
                activeJobs.delete(job.id);
                return;
              }

              // Auto-recover if chunk limit was exceeded
              if (errLower.includes("1,000,000,000,000") || errLower.includes("100,000,000,000") || errLower.includes("at a time")) {
                job.chunkSize = MAX_TRANSFER_CHUNK;
                job.totalTxs = Math.ceil(job.total / job.chunkSize);
                job.logs.push(`[${new Date().toLocaleTimeString()}] 🔄 Automatically clamped chunk to ₦1T per LagosLife rule. Retrying next chunk immediately...`);
                break;
              }

              // Fatal balance errors
              if (errLower.includes("need") || errLower.includes("money") || errLower.includes("balance") || errLower.includes("insufficient")) {
                job.logs.push(`[${new Date().toLocaleTimeString()}] 🛑 Insufficient treasury balance. Transfer paused.`);
                job.status = "PAUSED";
                activeJobs.delete(job.id);
                return;
              }

              // Other 4xx errors - mark as PAUSED so user can retry or adjust
              if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 404) {
                job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ Notice from server (${r.status}): ${errMsg}`);
                job.status = "PAUSED";
                activeJobs.delete(job.id);
                return;
              }

              // Transient network/server error backoff
              const backoffSec = Math.min(10 + attempts * 5, 30);
              job.logs.push(`[${new Date().toLocaleTimeString()}] 🔄 Retrying in ${backoffSec}s (attempt ${attempts})...`);
              let cd = 0;
              while (cd < backoffSec * 1000 && !workerState.cancelled && !workerState.paused) {
                await sleep(1000);
                cd += 1000;
              }
            }
          }
        }
      }

      if (workerState.cancelled) {
        job.status = "CANCELLED";
        job.logs.push(`[${new Date().toLocaleTimeString()}] 🛑 Transfer cancelled by user.`);
        persistClientJob(job, session);
      } else if (job.remaining === 0) {
        job.status = "COMPLETED";
        job.finishedAt = Date.now();
        job.estimatedRemainingMs = 0;
        job.estimatedFinishAt = job.finishedAt;
        const liveCheck = await fetchAccountData(session.account.cookie).catch(() => ({ ok: false }));
        if (liveCheck.ok) {
          session.account.money = liveCheck.money;
          job.verifiedDebit = true;
        }
        job.logs.push(`[${new Date().toLocaleTimeString()}] 🎉 100% Complete! All funds successfully delivered.`);
        persistClientJob(job, session);
      } else {
        job.status = "PAUSED";
        job.logs.push(`[${new Date().toLocaleTimeString()}] ⏸️ Transfer stopped with ₦${job.remaining.toLocaleString()} remaining.`);
        persistClientJob(job, session);
      }
    } catch (err) {
      console.error("Client worker exception:", err);
    } finally {
      activeJobs.delete(job.id);
    }
  })();
}

// Client Send
app.post("/api/client/send", async (req, res) => {
  const resolvedAuth = await resolveClientSession(req);
  if (!resolvedAuth) return res.status(401).json({ error: "Unauthenticated" });
  const session = resolvedAuth.session;
  const { to, amount, scheduledAt, twoStepCode, pin } = req.body;
  if (!to || !amount) return res.status(400).json({ error: "Recipient and amount required" });

  const cleanPin = pin ? String(pin).trim() : (session.account.pin || null);
  const cleanTwoStep = twoStepCode ? String(twoStepCode).trim() : (session.account.twoStepCode || null);
  if (cleanPin) session.account.pin = cleanPin;
  if (cleanTwoStep) session.account.twoStepCode = cleanTwoStep;

  // If user explicitly provided a separate 6-digit 2FA code upfront, pre-elevate session
  if (cleanTwoStep && cleanTwoStep.length === 6 && cleanTwoStep !== cleanPin) {
    try {
      const twoFaRes = await fetch("https://lagoslife.app/api/auth/2fa", {
        method: "POST",
        headers: {
          cookie: session.account.cookie,
          "content-type": "application/json",
          "origin": "https://lagoslife.app",
          "referer": "https://lagoslife.app/",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
        },
        body: JSON.stringify({ action: "step", code: cleanTwoStep })
      });
      if (twoFaRes.ok) {
        const newCookies = (typeof twoFaRes.headers.getSetCookie === "function" ? twoFaRes.headers.getSetCookie() : [])
          .map(c => c.split(";")[0]);
        if (newCookies.length) {
          session.account.cookie = mergeCookies(session.account.cookie, newCookies);
        }
      }
    } catch { }
  }

  const resolved = await resolveTargetIdAsync(to, session.account.cookie);
  if (!resolved || !resolved.id) {
    return res.status(400).json({ error: `Player '${to}' could not be found` });
  }

  const resolvedTo = resolved.id;
  const senderUser = (session.account.user || "").toLowerCase().replace(/^@/, "");
  const targetUser = (resolved.username || "").toLowerCase().replace(/^@/, "");
  if (resolvedTo === session.account.uid || (targetUser && targetUser === senderUser)) {
    return res.status(400).json({ error: "Cannot send money to yourself. Please enter a different recipient." });
  }
  const targetLabel = resolved.name ? `${resolved.name} (@${resolved.username})` : `@${resolved.username || resolvedTo}`;
  const totalNum = parseAmount(amount);
  if (!totalNum || totalNum <= 0) {
    return res.status(400).json({ error: "Please enter a valid transfer amount." });
  }
  const chunkSize = Math.min(totalNum, MAX_TRANSFER_CHUNK);
  const delayMs = 250;
  const jobId = `client_tx_${Date.now()}_${Math.random().toString(36).slice(7)}`;
  const totalTxs = Math.ceil(totalNum / chunkSize);

  let isScheduled = false;
  let scheduledTimestamp = null;
  if (scheduledAt) {
    const targetMs = new Date(scheduledAt).getTime();
    if (!isNaN(targetMs) && targetMs > Date.now()) {
      isScheduled = true;
      scheduledTimestamp = targetMs;
    }
  }

  const job = {
    id: jobId,
    receiptId: makeReceiptId(),
    type: "single",
    sender: session.account.name,
    target: resolvedTo,
    originalInput: to,
    targetLabel,
    total: totalNum,
    remaining: totalNum,
    chunkSize,
    totalTxs,
    txCount: 0,
    delayMs,
    pin: cleanPin,
    twoStepCode: cleanTwoStep,
    status: isScheduled ? "SCHEDULED" : "RUNNING",
    scheduledTimestamp,
    logs: [
      isScheduled
        ? `[${new Date().toLocaleTimeString()}] ⏰ Scheduled transfer queued for ${new Date(scheduledTimestamp).toLocaleString()}: ₦${totalNum.toLocaleString()} to ${targetLabel}`
        : `[${new Date().toLocaleTimeString()}] Transfer initialized: ₦${totalNum.toLocaleString()} to ${targetLabel}`
    ]
  };

  session.jobs.unshift(job);
  persistClientJob(job, session);
  if (!isScheduled) {
    runClientWorker(job, session);
  }

  res.json({ success: true, job });
});

// Client Batch Send
app.post("/api/client/batch", async (req, res) => {
  const resolved = await resolveClientSession(req);
  if (!resolved) return res.status(401).json({ error: "Unauthenticated" });

  const { session } = resolved;
  const { recipients, amountPerUser, scheduledAt, twoStepCode, pin } = req.body;
  if (!Array.isArray(recipients) || recipients.length === 0) {
    return res.status(400).json({ error: "Recipients array required" });
  }

  const cleanPin = pin ? String(pin).trim() : (session.account.pin || null);
  const cleanTwoStep = twoStepCode ? String(twoStepCode).trim() : (session.account.twoStepCode || null);
  if (cleanPin) session.account.pin = cleanPin;
  if (cleanTwoStep) session.account.twoStepCode = cleanTwoStep;

  // If user explicitly provided a separate 6-digit 2FA code upfront, pre-elevate session
  if (cleanTwoStep && cleanTwoStep.length === 6 && cleanTwoStep !== cleanPin) {
    try {
      const twoFaRes = await fetch("https://lagoslife.app/api/auth/2fa", {
        method: "POST",
        headers: {
          cookie: session.account.cookie,
          "content-type": "application/json",
          "origin": "https://lagoslife.app",
          "referer": "https://lagoslife.app/",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
        },
        body: JSON.stringify({ action: "step", code: cleanTwoStep })
      });
      if (twoFaRes.ok) {
        const newCookies = (typeof twoFaRes.headers.getSetCookie === "function" ? twoFaRes.headers.getSetCookie() : [])
          .map(c => c.split(";")[0]);
        if (newCookies.length) {
          session.account.cookie = mergeCookies(session.account.cookie, newCookies);
        }
      }
    } catch { }
  }

  const amount = parseAmount(amountPerUser);
  if (!amount || amount <= 0) {
    return res.status(400).json({ error: "Please enter a valid Amount Per Recipient (e.g. 100B, 1T, 5T)" });
  }

  const recipientQueue = parseBulkRecipientEntries(recipients, amount);
  if (recipientQueue.length === 0) {
    return res.status(400).json({ error: "No valid recipients found in the list" });
  }

  const jobId = `client_batch_${Date.now()}_${Math.random().toString(36).slice(7)}`;
  const totalAmount = recipientQueue.reduce((sum, item) => sum + item.targetAmount, 0);
  const totalTxs = recipientQueue.reduce((sum, item) => sum + Math.ceil(item.targetAmount / MAX_TRANSFER_CHUNK), 0);

  let isScheduled = false;
  let scheduledTimestamp = null;
  if (scheduledAt) {
    const targetMs = new Date(scheduledAt).getTime();
    if (!isNaN(targetMs) && targetMs > Date.now()) {
      isScheduled = true;
      scheduledTimestamp = targetMs;
    }
  }

  const job = {
    id: jobId,
    receiptId: makeReceiptId(),
    type: "batch",
    sender: session.account.name,
    target: `${recipientQueue.length} recipients`,
    recipients: recipientQueue.map(r => r.rawInput),
    recipientQueue,
    amountPerUser: amount,
    targetLabel: `Bulk (${recipientQueue.length} players)`,
    total: totalAmount,
    remaining: totalAmount,
    chunkSize: Math.min(amount, MAX_TRANSFER_CHUNK),
    totalTxs,
    txCount: 0,
    pin: cleanPin,
    twoStepCode: cleanTwoStep,
    status: isScheduled ? "SCHEDULED" : "RUNNING",
    scheduledTimestamp,
    logs: [
      isScheduled
        ? `[${new Date().toLocaleTimeString()}] ⏰ Scheduled bulk transfer queued for ${new Date(scheduledTimestamp).toLocaleString()}: ${recipientQueue.length} recipients (Total: ₦${totalAmount.toLocaleString()})`
        : `[${new Date().toLocaleTimeString()}] Bulk transfer queued for ${recipientQueue.length} recipients (Total: ₦${totalAmount.toLocaleString()})`
    ]
  };

  session.jobs.unshift(job);
  persistClientJob(job, session);
  if (!isScheduled) {
    runClientWorker(job, session);
  }

  res.json({ success: true, job });
});

// Client Start Scheduled Job Now
app.post("/api/client/start-now", async (req, res) => {
  const resolvedAuth = await resolveClientSession(req);
  if (!resolvedAuth) return res.status(401).json({ error: "Unauthenticated" });
  const { jobId } = req.body;
  const session = resolvedAuth.session;
  const job = await findClientJobForUser(session, jobId);
  if (!job) return res.status(404).json({ error: "Job not found" });

  if (job.status !== "SCHEDULED") {
    return res.status(400).json({ error: `Job is currently ${job.status}, not SCHEDULED.` });
  }

  job.status = "RUNNING";
  job.logs = job.logs || [];
  job.logs.push(`[${new Date().toLocaleTimeString()}] ⚡ Manually triggered by user ahead of schedule.`);
  persistClientJob(job, session);
  runClientWorker(job, session);
  res.json({ success: true, message: "Job launched immediately", job });
});

// Client Pause Job
app.post("/api/client/pause", async (req, res) => {
  const resolved = await resolveClientSession(req);
  if (!resolved) return res.status(401).json({ error: "Unauthenticated" });
  const { jobId } = req.body;
  const { session } = resolved;
  const job = await findClientJobForUser(session, jobId);
  if (!job) return res.status(404).json({ error: "Job not found" });

  job.status = "PAUSED";
  job.logs = job.logs || [];
  job.logs.push(`[${new Date().toLocaleTimeString()}] ⏸️ Transfer paused by user.`);
  if (activeJobs.has(jobId)) {
    activeJobs.get(jobId).paused = true;
  }
  await upsertClientJob(session.account.user, job).catch(() => { });
  persistClientJob(job, session);
  res.json({ success: true, message: "Transfer paused", job });
});

// Client Resume Job
app.post("/api/client/resume", async (req, res) => {
  const resolvedAuth = await resolveClientSession(req);
  if (!resolvedAuth) return res.status(401).json({ error: "Unauthenticated" });
  const { jobId, twoStepCode, code, pin } = req.body;
  const session = resolvedAuth.session;
  const job = await findClientJobForUser(session, jobId);
  if (!job) return res.status(404).json({ error: "Job not found" });

  const providedCode = pin || twoStepCode || code;
  if (providedCode) {
    const cleanCode = String(providedCode).trim();

    // Only call /api/auth/2fa if the job specifically paused for a 2FA Authenticator/Email challenge
    if (job.twoStepType === "2fa") {
      try {
        const twoFaRes = await fetch("https://lagoslife.app/api/auth/2fa", {
          method: "POST",
          headers: {
            cookie: session.account.cookie,
            "content-type": "application/json",
            "origin": "https://lagoslife.app",
            "referer": "https://lagoslife.app/",
            "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
          },
          body: JSON.stringify({ action: "step", code: cleanCode })
        });
        const twoFaData = await twoFaRes.json().catch(() => ({}));

        if (twoFaRes.ok) {
          const newCookies = (typeof twoFaRes.headers.getSetCookie === "function" ? twoFaRes.headers.getSetCookie() : [])
            .map(c => c.split(";")[0]);
          if (newCookies.length) {
            session.account.cookie = mergeCookies(session.account.cookie, newCookies);
          }
          job.logs.push(`[${new Date().toLocaleTimeString()}] 🛡️ Two-Step 2FA verified with LagosLife! Session elevated ✅`);
          job.twoStepCode = cleanCode;
          session.account.twoStepCode = cleanCode;
          job.needsTwoStep = false;
          job.twoStepType = null;
        } else if (twoFaData.error && (twoFaData.error.toLowerCase().includes("code") || twoFaData.error.toLowerCase().includes("expired"))) {
          job.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Two-step 2FA verification failed: ${twoFaData.error}`);
          return res.status(400).json({ error: twoFaData.error, job });
        } else {
          // Fallback: treat as PIN if 2FA endpoint wasn't expecting a step code
          job.pin = cleanCode;
          session.account.pin = cleanCode;
          job.needsTwoStep = false;
          job.twoStepType = null;
        }
      } catch (err) {
        console.error("2FA step error:", err.message);
        job.twoStepCode = cleanCode;
        session.account.twoStepCode = cleanCode;
        job.needsTwoStep = false;
        job.twoStepType = null;
      }
    } else {
      // Transaction PIN — save once for the entire session and all bulk chunks
      job.pin = cleanCode;
      session.account.pin = cleanCode;
      job.needsTwoStep = false;
      job.twoStepType = null;
      job.logs.push(`[${new Date().toLocaleTimeString()}] 🔒 Transaction PIN saved (${cleanCode.replace(/./g, "•")}) — all remaining chunks will send automatically ✅`);
    }
  }

  // Enforce proper 1T max chunks on resume (skip for spray jobs so stack size & count stay intact)
  if (job.type !== "spray" && job.type !== "SPRAY") {
    job.chunkSize = Math.min(job.chunkSize || MAX_TRANSFER_CHUNK, MAX_TRANSFER_CHUNK);
    if (job.type !== "batch" && job.type !== "BATCH") {
      job.totalTxs = Math.ceil(job.total / job.chunkSize);
    }
  }
  job.status = "RUNNING";
  job.logs.push(`[${new Date().toLocaleTimeString()}] ▶️ ${job.type === "spray" ? "Auto-Sprayer" : "Transfer"} resumed.`);
  if (activeJobs.has(jobId)) {
    activeJobs.get(jobId).paused = false;
  } else if (job.remaining > 0 || (job.type === "spray" && (job.txCount || 0) < (job.totalTxs || 100))) {
    runClientWorker(job, session);
  }
  res.json({ success: true, message: "Transfer resumed", job });
});

// Official LagosLife Party Spray Stacks (module 6332 SPRAY_STACKS)
function resolveSprayStack(raw) {
  const validStacks = [
    { id: "k1", amount: 1000, label: "₦1K" },
    { id: "k5", amount: 5000, label: "₦5K" },
    { id: "k50", amount: 50000, label: "₦50K" },
    { id: "k500", amount: 500000, label: "₦500K" },
    { id: "m5", amount: 5000000, label: "₦5M" },
    { id: "m50", amount: 50000000, label: "₦50M" },
    { id: "b1", amount: 1000000000, label: "₦1B" },
    { id: "b50", amount: 50000000000, label: "₦50B" }
  ];
  if (typeof raw === "string") {
    const clean = raw.trim().toLowerCase();
    const byId = validStacks.find((s) => s.id === clean);
    if (byId) return byId;
  }
  const num = Number(raw) || 1000000000;
  let best = validStacks[validStacks.length - 1];
  let bestDiff = Infinity;
  for (const s of validStacks) {
    const diff = Math.abs(s.amount - num);
    if (diff <= bestDiff) {
      bestDiff = diff;
      best = s;
    }
  }
  return best;
}

// Helper: Automatically knock/enter house or RSVP/enter venue so /api/spray/party succeeds
async function ensureInPartyOrVenue(cookie, { partyKind, hostId, venueId, eventCode }) {
  const reqHeaders = {
    cookie,
    "content-type": "application/json",
    accept: "application/json",
    origin: "https://lagoslife.app",
    referer: "https://lagoslife.app/",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
  };

  try {
    if (eventCode) {
      await fetch("https://lagoslife.app/api/events", {
        method: "POST",
        headers: reqHeaders,
        body: JSON.stringify({ action: "rsvp", code: eventCode, going: true })
      }).catch(() => null);
    }

    if (partyKind === "house" && hostId) {
      await fetch(`https://lagoslife.app/api/homes/${encodeURIComponent(hostId)}/knock`, {
        method: "POST",
        headers: reqHeaders
      }).catch(() => null);
      await fetch(`https://lagoslife.app/api/homes/${encodeURIComponent(hostId)}`, {
        method: "GET",
        headers: reqHeaders
      }).catch(() => null);
      const feedRes = await fetch(`https://lagoslife.app/api/spray/party?host=${encodeURIComponent(hostId)}`, {
        headers: reqHeaders
      }).catch(() => null);
      if (feedRes && feedRes.ok) {
        return await feedRes.json().catch(() => null);
      }
    } else if (partyKind === "venue" && venueId) {
      const feedRes = await fetch(`https://lagoslife.app/api/spray/party?at=${encodeURIComponent(venueId)}`, {
        headers: reqHeaders
      }).catch(() => null);
      if (feedRes && feedRes.ok) {
        return await feedRes.json().catch(() => null);
      }
    }
  } catch { }
  return null;
}

// Helper: Fetch active events from /api/events for smart host/venue matching
async function fetchActiveEventsList(cookie) {
  try {
    const res = await fetch("https://lagoslife.app/api/events", {
      headers: {
        cookie,
        accept: "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
      }
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const rawList = [
      ...(Array.isArray(data.hosting) ? data.hosting : []),
      ...(Array.isArray(data.invites) ? data.invites : []),
      ...(Array.isArray(data.going) ? data.going : [])
    ];
    const seen = new Set();
    const events = [];
    const now = Date.now();
    for (const ev of rawList) {
      if (!ev || !ev.code || seen.has(ev.code)) continue;
      seen.add(ev.code);
      const isVenue = Boolean(ev.place && ev.place !== "home");
      const startsAt = Number(ev.startsAt) || 0;
      const minsUntil = startsAt ? Math.round((startsAt - now) / 60000) : 0;
      events.push({
        code: ev.code,
        kind: ev.kind || "party",
        title: ev.title || "Party",
        status: ev.status || "on",
        place: ev.place || "home",
        placeLabel: ev.placeLabel || (isVenue ? ev.place : "House"),
        placeEmoji: ev.placeEmoji || (isVenue ? "🍾" : "🏠"),
        placeArea: ev.placeArea || "",
        partyKind: isVenue ? "venue" : "house",
        hostOrVenue: isVenue ? ev.place : (ev.host?.username || ev.host?.id || ""),
        startsAt,
        minsUntil,
        isLiveNow: minsUntil <= 15,
        host: ev.host ? { id: ev.host.id, username: ev.host.username } : null,
        cohost: ev.cohost ? { id: ev.cohost.id, username: ev.cohost.username } : null
      });
    }
    return events;
  } catch {
    return [];
  }
}

// Helper: Resolve party location (house vs venue) and matched event
async function resolveSprayLocation(cookie, { partyKind, hostOrVenue, target, eventCode, liveEvents }) {
  const events = liveEvents || (await fetchActiveEventsList(cookie));
  let kind = partyKind === "venue" ? "venue" : "house";
  let resolvedHostId = "";
  let resolvedHostLabel = "";
  let matchedEvent = null;

  const cleanInput = String(hostOrVenue || "").trim().replace(/^@/, "");
  const cleanTargetInput = String(target || "").trim().replace(/^@/, "");
  if (!cleanInput && !cleanTargetInput) {
    return { error: kind === "venue" ? "Club / Venue ID is required" : "Party Host @username or ID is required" };
  }

  const lowerInput = cleanInput.toLowerCase();
  const lowerTarget = cleanTargetInput.toLowerCase();
  matchedEvent = events.find((ev) => {
    if (eventCode && ev.code === eventCode) return true;
    if (lowerInput && (
      ev.code.toLowerCase() === lowerInput ||
      (ev.place && ev.place.toLowerCase() === lowerInput && ev.place !== "home") ||
      ev.host?.username?.toLowerCase() === lowerInput ||
      ev.host?.id === cleanInput ||
      ev.cohost?.username?.toLowerCase() === lowerInput ||
      ev.cohost?.id === cleanInput
    )) return true;
    if (lowerTarget && (
      ev.host?.username?.toLowerCase() === lowerTarget ||
      ev.host?.id === cleanTargetInput ||
      ev.cohost?.username?.toLowerCase() === lowerTarget ||
      ev.cohost?.id === cleanTargetInput
    )) return true;
    return false;
  }) || null;

  if (matchedEvent && matchedEvent.partyKind === "venue") {
    kind = "venue";
    resolvedHostId = matchedEvent.place;
    resolvedHostLabel = `${matchedEvent.placeEmoji} ${matchedEvent.placeLabel} (${matchedEvent.title})`;
  } else if (matchedEvent && matchedEvent.partyKind === "house" && matchedEvent.host?.id) {
    kind = "house";
    resolvedHostId = matchedEvent.host.id;
    resolvedHostLabel = `@${matchedEvent.host.username} (${matchedEvent.title})`;
  } else if (kind === "house") {
    const hostRes = await resolveTargetIdAsync(cleanInput || cleanTargetInput, cookie);
    if (!hostRes || !hostRes.id) {
      return { error: `Could not resolve Party Host "${hostOrVenue}". Try pasting their 20-character ID or tap an active event card.` };
    }
    resolvedHostId = hostRes.id;
    resolvedHostLabel = `@${hostRes.username || cleanInput}`;
  } else {
    resolvedHostId = cleanInput;
    resolvedHostLabel = cleanInput;
  }

  return { kind, resolvedHostId, resolvedHostLabel, matchedEvent, cleanInput, cleanTargetInput, lowerInput, lowerTarget };
}

// Helper: Scan people currently at a party (room + event faces + spray feed)
async function scanPartyGuests(cookie, { partyKind, resolvedHostId, matchedEvent, eventCode, selfUid }) {
  const reqHeaders = {
    cookie,
    accept: "application/json",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
  };

  const guestsMap = new Map();
  const addGuest = (id, username, role, inRoom) => {
    if (!id || (selfUid && id === selfUid)) return;
    const cleanUser = String(username || "").replace(/^@/, "");
    const existing = guestsMap.get(id);
    if (existing) {
      if (!existing.username && cleanUser) existing.username = cleanUser;
      if (inRoom) existing.inRoom = true;
      if (role === "Host" || role === "Cohost") existing.role = role;
      return;
    }
    guestsMap.set(id, {
      id,
      username: cleanUser || id,
      role: role || (inRoom ? "In Room" : "Event Guest"),
      inRoom: Boolean(inRoom)
    });
  };

  if (matchedEvent?.host?.id) addGuest(matchedEvent.host.id, matchedEvent.host.username, "Host", true);
  if (matchedEvent?.cohost?.id) addGuest(matchedEvent.cohost.id, matchedEvent.cohost.username, "Cohost", true);

  const queryParam = partyKind === "venue"
    ? `at=${encodeURIComponent(resolvedHostId)}`
    : `host=${encodeURIComponent(resolvedHostId)}`;
  const evCode = matchedEvent?.code || eventCode || null;

  const [roomRes, evRes, sprayRes, homeRes, worldRes] = await Promise.all([
    fetch(`https://lagoslife.app/api/room?${queryParam}&since=0`, { headers: reqHeaders }).catch(() => null),
    evCode ? fetch(`https://lagoslife.app/api/events?code=${encodeURIComponent(evCode)}`, { headers: reqHeaders }).catch(() => null) : Promise.resolve(null),
    fetch(`https://lagoslife.app/api/spray/party?${queryParam}`, { headers: reqHeaders }).catch(() => null),
    partyKind === "house"
      ? fetch(`https://lagoslife.app/api/homes/${encodeURIComponent(resolvedHostId)}`, { headers: reqHeaders }).catch(() => null)
      : Promise.resolve(null),
    partyKind === "venue"
      ? fetch("https://lagoslife.app/api/world", {
        method: "POST",
        headers: { ...reqHeaders, "content-type": "application/json" },
        body: JSON.stringify({ location: resolvedHostId })
      }).catch(() => null)
      : Promise.resolve(null)
  ]);

  let roomCount = 0;
  let roomAccess = roomRes ? roomRes.status : 0;
  if (roomRes && roomRes.ok) {
    const room = await roomRes.json().catch(() => ({}));
    const list = [
      ...(Array.isArray(room.guests) ? room.guests : []),
      ...(Array.isArray(room.people) ? room.people : []),
      ...(Array.isArray(room.players) ? room.players : []),
      ...(Array.isArray(room.occupants) ? room.occupants : []),
      ...(Array.isArray(room.users) ? room.users : [])
    ];
    for (const g of list) {
      const gid = g?.id || g?.userId;
      if (gid) {
        roomCount++;
        addGuest(gid, g.username || g.user || gid, "In Room", true);
      }
    }
    for (const m of (Array.isArray(room.messages) ? room.messages : [])) {
      const mid = m?.userId || m?.fromId || m?.uid;
      const muser = m?.username || m?.from || m?.user;
      if (mid && muser) {
        roomCount++;
        addGuest(mid, muser, "In Room", true);
      }
    }
  }

  if (homeRes && homeRes.ok) {
    const hData = await homeRes.json().catch(() => ({}));
    const hList = [
      ...(Array.isArray(hData.guests) ? hData.guests : []),
      ...(Array.isArray(hData.visitors) ? hData.visitors : []),
      ...(Array.isArray(hData.players) ? hData.players : []),
      ...(Array.isArray(hData.people) ? hData.people : []),
      ...(Array.isArray(hData.occupants) ? hData.occupants : []),
      ...(Array.isArray(hData.here) ? hData.here : [])
    ];
    for (const g of hList) {
      const gid = g?.id || g?.userId;
      if (gid) {
        roomCount++;
        addGuest(gid, g.username || g.user || gid, "In Room", true);
      }
    }
  }

  if (worldRes && worldRes.ok) {
    const wData = await worldRes.json().catch(() => ({}));
    for (const p of (Array.isArray(wData.players) ? wData.players : [])) {
      const pid = p?.id || p?.userId;
      if (pid) {
        roomCount++;
        addGuest(pid, p.username || pid, "In Room", true);
      }
    }
  }

  if (evRes && evRes.ok) {
    const evData = await evRes.json().catch(() => ({}));
    const ev = evData?.event || evData || {};
    if (ev.host?.id) addGuest(ev.host.id, ev.host.username, "Host", true);
    if (ev.cohost?.id) addGuest(ev.cohost.id, ev.cohost.username, "Cohost", true);
    for (const f of (Array.isArray(ev.faces) ? ev.faces : [])) {
      if (f?.id) addGuest(f.id, f.username, "Event Guest", false);
    }
  }

  if (sprayRes && sprayRes.ok) {
    const spData = await sprayRes.json().catch(() => ({}));
    const spList = [
      ...(Array.isArray(spData.guests) ? spData.guests : []),
      ...(Array.isArray(spData.participants) ? spData.participants : []),
      ...(Array.isArray(spData.people) ? spData.people : [])
    ];
    for (const p of spList) {
      const pid = p?.id || p?.userId;
      if (pid) addGuest(pid, p.username || pid, "In Room", true);
    }
    for (const s of (Array.isArray(spData.sprays) ? spData.sprays : (Array.isArray(spData.feed) ? spData.feed : []))) {
      if (s?.to && s?.toUsername) addGuest(s.to, s.toUsername, "In Room", true);
      if (s?.from && s?.fromUsername) addGuest(s.from, s.fromUsername, "In Room", true);
    }
  }

  return { guests: Array.from(guestsMap.values()), roomCount, roomAccess };
}

// Scan Party Guests for Bulk Auto-Sprayer
app.post("/api/client/spray/scan-guests", async (req, res) => {
  try {
    const resolvedAuth = await resolveClientSession(req);
    if (!resolvedAuth) return res.status(401).json({ error: "Unauthenticated" });
    const session = resolvedAuth.session;
    const { partyKind, hostOrVenue, target, eventCode } = req.body || {};

    const loc = await resolveSprayLocation(session.account.cookie, { partyKind, hostOrVenue, target, eventCode });
    if (loc.error) return res.status(400).json({ error: loc.error });

    await ensureInPartyOrVenue(session.account.cookie, {
      partyKind: loc.kind,
      hostId: loc.kind === "house" ? loc.resolvedHostId : (loc.matchedEvent?.host?.id || null),
      venueId: loc.kind === "venue" ? loc.resolvedHostId : null,
      eventCode: loc.matchedEvent?.code || eventCode || null
    });

    const scan = await scanPartyGuests(session.account.cookie, {
      partyKind: loc.kind,
      resolvedHostId: loc.resolvedHostId,
      matchedEvent: loc.matchedEvent,
      eventCode,
      selfUid: session.account.uid
    });

    return res.json({
      success: true,
      partyKind: loc.kind,
      hostId: loc.resolvedHostId,
      hostLabel: loc.resolvedHostLabel,
      eventCode: loc.matchedEvent?.code || eventCode || null,
      guests: scan.guests,
      roomCount: scan.roomCount,
      roomAccess: scan.roomAccess
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to scan party guests" });
  }
});

// Client Auto-Sprayer (Party Money Gun — Single & Bulk Queue)
app.post("/api/client/spray", async (req, res) => {
  try {
    const resolvedAuth = await resolveClientSession(req);
    if (!resolvedAuth) return res.status(401).json({ error: "Unauthenticated" });

    const session = resolvedAuth.session;
    const {
      partyKind,
      hostOrVenue,
      target,
      targets,
      pastedUsernames,
      skipIfNotInParty,
      bulkMode,
      stackAmount,
      stackId,
      count,
      delayMs,
      pin,
      twoStepCode,
      rawPayload,
      eventCode
    } = req.body || {};

    const cleanPin = pin ? String(pin).trim() : (session.account.pin || null);
    const cleanTwoStep = twoStepCode ? String(twoStepCode).trim() : (session.account.twoStepCode || null);
    if (cleanPin) session.account.pin = cleanPin;
    if (cleanTwoStep) session.account.twoStepCode = cleanTwoStep;

    let parsedRaw = null;
    if (rawPayload && typeof rawPayload === "object") {
      parsedRaw = rawPayload;
    } else if (typeof rawPayload === "string" && rawPayload.trim().startsWith("{")) {
      try {
        parsedRaw = JSON.parse(rawPayload.trim());
      } catch (e) {
        return res.status(400).json({ error: "Invalid Raw JSON payload format" });
      }
    }

    let kind = partyKind === "venue" ? "venue" : "house";
    let resolvedHostId = "";
    let resolvedHostLabel = "";
    let resolvedTargetId = "";
    let resolvedTargetLabel = "";
    let matchedEvent = null;
    let queueTargets = [];
    let skippedNotInParty = [];

    if (parsedRaw) {
      resolvedTargetId = parsedRaw.to || "party-target";
      resolvedTargetLabel = parsedRaw.to ? `ID: ${parsedRaw.to}` : "Party Target";
      resolvedHostId = parsedRaw.host || parsedRaw.at || "party";
      resolvedHostLabel = parsedRaw.host ? `Host ${parsedRaw.host}` : `Venue ${parsedRaw.at || ""}`;
      kind = parsedRaw.at ? "venue" : "house";
    } else {
      const loc = await resolveSprayLocation(session.account.cookie, { partyKind, hostOrVenue, target, eventCode });
      if (loc.error) return res.status(400).json({ error: loc.error });

      kind = loc.kind;
      resolvedHostId = loc.resolvedHostId;
      resolvedHostLabel = loc.resolvedHostLabel;
      matchedEvent = loc.matchedEvent;

      // Pre-join / knock house or RSVP event automatically before scanning room
      await ensureInPartyOrVenue(session.account.cookie, {
        partyKind: kind,
        hostId: kind === "house" ? resolvedHostId : (matchedEvent?.host?.id || null),
        venueId: kind === "venue" ? resolvedHostId : null,
        eventCode: matchedEvent?.code || eventCode || null
      });

      const hasSelectedTargets = Array.isArray(targets) && targets.length > 0;
      const pastedList = Array.isArray(pastedUsernames)
        ? pastedUsernames
        : String(pastedUsernames || "")
          .split(/[\s,;]+/)
          .map((u) => u.trim().replace(/^@/, ""))
          .filter(Boolean);

      if (hasSelectedTargets || pastedList.length > 0) {
        const scan = await scanPartyGuests(session.account.cookie, {
          partyKind: kind,
          resolvedHostId,
          matchedEvent,
          eventCode,
          selfUid: session.account.uid
        });
        const partyByLower = new Map();
        const partyById = new Map();
        for (const g of scan.guests) {
          if (g.username) partyByLower.set(g.username.toLowerCase(), g);
          if (g.id) partyById.set(g.id, g);
        }
        const queuedIds = new Set();
        const addQueued = (g) => {
          if (!g || !g.id || g.id === session.account.uid || queuedIds.has(g.id)) return;
          queuedIds.add(g.id);
          queueTargets.push({ id: g.id, username: g.username || g.id });
        };

        if (hasSelectedTargets) {
          for (const t of targets) {
            if (typeof t === "object" && t?.id) {
              addQueued({ id: t.id, username: t.username || t.id });
            } else {
              const raw = String(t || "").trim().replace(/^@/, "");
              if (!raw) continue;
              const match = partyById.get(raw) || partyByLower.get(raw.toLowerCase());
              if (match) {
                addQueued(match);
              } else {
                const resId = await resolveTargetIdAsync(raw, session.account.cookie);
                if (resId && resId.id) addQueued({ id: resId.id, username: resId.username || raw });
              }
            }
          }
        }

        const shouldSkipAbsent = skipIfNotInParty !== false;
        const canVerifyInParty = scan.guests.length > 0;
        const uniquePasted = [...new Set(pastedList.map((u) => u.replace(/^@/, "")))];
        for (const uname of uniquePasted) {
          const match = partyById.get(uname) || partyByLower.get(uname.toLowerCase());
          if (match) {
            addQueued(match);
          } else if (shouldSkipAbsent && canVerifyInParty) {
            skippedNotInParty.push(`@${uname}`);
          } else {
            const resId = await resolveTargetIdAsync(uname, session.account.cookie);
            if (resId && resId.id) {
              addQueued({ id: resId.id, username: resId.username || uname });
            } else {
              skippedNotInParty.push(`@${uname}`);
            }
          }
        }

        if (queueTargets.length === 0) {
          return res.status(400).json({
            error: skippedNotInParty.length > 0
              ? `None of the queued/pasted usernames are at this party (Skipped: ${skippedNotInParty.join(", ")})`
              : "No valid party targets found to spray."
          });
        }
        resolvedTargetId = queueTargets[0].id;
        resolvedTargetLabel = queueTargets.length === 1
          ? `@${queueTargets[0].username}`
          : `${queueTargets.length} Party Guests (@${queueTargets[0].username} + ${queueTargets.length - 1} more)`;
      } else {
        // Single-target mode (backwards-compatible)
        const { cleanTargetInput, lowerInput, lowerTarget } = loc;
        if (!cleanTargetInput) {
          if (matchedEvent) {
            if (lowerInput && matchedEvent.cohost?.username?.toLowerCase() === lowerInput) {
              resolvedTargetId = matchedEvent.cohost.id;
              resolvedTargetLabel = `@${matchedEvent.cohost.username} (Celebrant)`;
            } else if (matchedEvent.host?.id) {
              resolvedTargetId = matchedEvent.host.id;
              resolvedTargetLabel = `@${matchedEvent.host.username} (Celebrant)`;
            }
          }
          if (!resolvedTargetId && kind === "house") {
            resolvedTargetId = resolvedHostId;
            resolvedTargetLabel = `${resolvedHostLabel} (Host)`;
          }
          if (!resolvedTargetId && kind === "venue") {
            return res.status(400).json({ error: "Please enter the @username of the Celebrant/Player you want to spray at the venue" });
          }
        } else {
          if (matchedEvent && matchedEvent.host?.username?.toLowerCase() === lowerTarget) {
            resolvedTargetId = matchedEvent.host.id;
            resolvedTargetLabel = `@${matchedEvent.host.username}`;
          } else if (matchedEvent && matchedEvent.cohost?.username?.toLowerCase() === lowerTarget) {
            resolvedTargetId = matchedEvent.cohost.id;
            resolvedTargetLabel = `@${matchedEvent.cohost.username}`;
          } else {
            const targRes = await resolveTargetIdAsync(cleanTargetInput, session.account.cookie);
            if (!targRes || !targRes.id) {
              return res.status(400).json({ error: `Could not resolve spray target "${target}". Check the @username spelling.` });
            }
            resolvedTargetId = targRes.id;
            resolvedTargetLabel = `@${targRes.username || cleanTargetInput}`;
          }
        }
      }
    }

    const perPersonCount = Math.max(1, Math.min(Number(count) || 100, 10000));
    const effectiveBulkMode = bulkMode === "per_person" ? "per_person" : "rotate";
    const totalSprays = queueTargets.length > 0 && effectiveBulkMode === "per_person"
      ? perPersonCount * queueTargets.length
      : perPersonCount;
    const stackObj = resolveSprayStack(parsedRaw?.stack || stackId || stackAmount || 1000000000);
    const numericStack = stackObj.amount;
    const totalNaira = totalSprays * numericStack;
    const speedMs = Math.max(100, Number(delayMs) || 350);

    const initialLogs = [
      `[${new Date().toLocaleTimeString()}] 💸 Money Gun armed: ${totalSprays}x sprays of ${stackObj.label} [stack="${stackObj.id}"] (Total: ₦${totalNaira.toLocaleString()}) on ${resolvedTargetLabel} at ${resolvedHostLabel}`,
      ...(queueTargets.length > 0 ? [`[${new Date().toLocaleTimeString()}] 👥 Bulk Spray Queue (${queueTargets.length}, mode=${effectiveBulkMode}): ${queueTargets.map((q) => "@" + q.username).join(", ")}`] : []),
      ...(skippedNotInParty.length > 0 ? [`[${new Date().toLocaleTimeString()}] ⏭️ Skipped (not at party): ${skippedNotInParty.join(", ")}`] : []),
      ...(matchedEvent ? [`[${new Date().toLocaleTimeString()}] 🎉 Matched Event: "${matchedEvent.title}" (${matchedEvent.partyKind === "venue" ? `Venue: ${matchedEvent.place}` : `House Host: @${matchedEvent.host?.username}`})`] : []),
      ...(matchedEvent && !matchedEvent.isLiveNow && matchedEvent.minsUntil > 0
        ? [`[${new Date().toLocaleTimeString()}] ⏰ Note: "${matchedEvent.title}" is scheduled to start in ~${Math.floor(matchedEvent.minsUntil / 60)}h ${matchedEvent.minsUntil % 60}m. LagosLife only unlocks spraying once the event starts.`]
        : []),
      ...(cleanPin ? [`[${new Date().toLocaleTimeString()}] 🔒 Transaction PIN attached for automatic non-stop spraying.`] : [])
    ];

    const jobId = `cjob_spray_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const job = {
      id: jobId,
      type: "spray",
      partyKind: kind,
      hostOrVenue: resolvedHostId,
      hostId: resolvedHostId,
      hostLabel: resolvedHostLabel,
      eventCode: matchedEvent?.code || eventCode || null,
      alternateHostId: matchedEvent?.host?.id || null,
      alternateVenue: matchedEvent?.place !== "home" ? matchedEvent?.place : null,
      target: resolvedTargetId,
      targetLabel: `💸 ${resolvedTargetLabel}`,
      targets: queueTargets.length > 0 ? queueTargets : null,
      bulkMode: queueTargets.length > 0 ? effectiveBulkMode : null,
      perPersonCount: queueTargets.length > 0 ? perPersonCount : null,
      targetIndex: 0,
      currentTargetSprays: 0,
      stackId: stackObj.id,
      stackValue: stackObj.id,
      rawPayload: parsedRaw,
      chunkSize: numericStack,
      totalTxs: totalSprays,
      txCount: 0,
      total: totalNaira,
      remaining: totalNaira,
      delayMs: speedMs,
      pin: cleanPin,
      twoStepCode: cleanTwoStep,
      status: "RUNNING",
      createdAt: new Date().toISOString(),
      logs: initialLogs
    };

    session.jobs.unshift(job);
    runClientWorker(job, session);
    return res.json({
      success: true,
      message: "Auto-Sprayer started!",
      job,
      matchedEvent,
      queued: queueTargets,
      skipped: skippedNotInParty
    });
  } catch (err) {
    console.error("Spray endpoint error:", err);
    return res.status(500).json({ error: err.message || "Failed to start Auto-Sprayer" });
  }
});

// Auto-detect active party / venue / live events from /api/save, /api/events, and /api/homes
app.get("/api/client/detect-party", async (req, res) => {
  const resolved = await resolveClientSession(req);
  if (!resolved) return res.status(401).json({ error: "Unauthenticated" });
  const { session } = resolved;

  try {
    const reqHeaders = {
      cookie: session.account.cookie,
      accept: "application/json",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
    };
    const [saveRes, events, homesRes] = await Promise.all([
      fetch("https://lagoslife.app/api/save", { headers: reqHeaders }).catch(() => null),
      fetchActiveEventsList(session.account.cookie),
      fetch("https://lagoslife.app/api/homes", { headers: reqHeaders }).catch(() => null)
    ]);

    const data = saveRes && saveRes.ok ? await saveRes.json().catch(() => ({})) : {};
    const homesData = homesRes && homesRes.ok ? await homesRes.json().catch(() => ({})) : {};
    const g = data?.game || {};

    let partyHost = g.visitingHouse || g.partyHost || g.atHouse || g.party?.host || null;
    const rawLoc = g.venue || g.atVenue || g.party?.venue || (g.location && g.location !== "home" ? g.location : null);
    let venue = rawLoc || null;
    let detectedEvent = null;

    // Check if any event is currently live or matches current venue/host
    const liveEvent = events.find((e) => e.isLiveNow) || events[0] || null;
    if (venue) {
      detectedEvent = events.find((e) => e.place === venue) || null;
    }
    if (!partyHost && !venue && liveEvent) {
      detectedEvent = liveEvent;
      if (liveEvent.partyKind === "venue") {
        venue = liveEvent.place;
      } else if (liveEvent.host?.username) {
        partyHost = liveEvent.host.username;
      }
    }

    const activeHomes = (Array.isArray(homesData?.homes) ? homesData.homes : [])
      .filter((h) => h && h.atHome)
      .slice(0, 12)
      .map((h) => ({
        id: h.id,
        username: h.username,
        home: h.home
      }));

    return res.json({
      success: true,
      partyHost,
      venue,
      detectedEvent,
      events,
      activeHomes,
      username: data?.account?.username || session.account.user,
      balance: g.money ?? 0
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Client Resend 2FA Email Code
app.post("/api/client/resend-code", async (req, res) => {
  const resolvedAuth = await resolveClientSession(req);
  if (!resolvedAuth) return res.status(401).json({ error: "Unauthenticated" });
  const session = resolvedAuth.session;

  try {
    const r = await fetch("https://lagoslife.app/api/auth/2fa", {
      method: "POST",
      headers: {
        cookie: session.account.cookie,
        "content-type": "application/json",
        accept: "application/json",
        "origin": "https://lagoslife.app",
        "referer": "https://lagoslife.app/",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
      },
      body: JSON.stringify({ action: "send" })
    });
    const data = await r.json().catch(() => ({}));
    if (r.ok) {
      return res.json({ success: true, message: data.to ? `2FA code sent to ${data.to}` : "2FA code sent to your email!" });
    } else {
      return res.status(r.status).json({ error: data.error || "Failed to trigger email code" });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

const usedImapMessageIds = new Set();

function extractReadableEmailText(rawSource) {
  const raw = String(rawSource || "");
  const headerEnd = raw.search(/\r?\n\r?\n/);
  const bodyOnly = headerEnd >= 0 ? raw.slice(headerEnd + 4) : raw;
  const decodedParts = [bodyOnly.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))];
  for (const m of bodyOnly.matchAll(/Content-Transfer-Encoding:\s*base64[\s\S]*?\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/gi)) {
    try {
      decodedParts.push(Buffer.from(m[1].replace(/\s+/g, ""), "base64").toString("utf8"));
    } catch { }
  }
  return decodedParts.join("\n").replace(/<[^>]+>/g, " ");
}

async function fetchLatestGmail2faCode({ user, pass, minTimestampMs }) {
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user, pass: String(pass).replace(/\s+/g, "") },
    logger: false
  });
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const total = client.mailbox?.exists || 0;
      if (total <= 0) return null;
      const fromSeq = Math.max(1, total - 12);
      const candidates = [];
      for await (const msg of client.fetch(`${fromSeq}:*`, { envelope: true, source: true })) {
        const msgDate = msg.envelope?.date ? new Date(msg.envelope.date).getTime() : 0;
        const msgId = msg.envelope?.messageId || `${msg.seq}:${msgDate}`;
        if (usedImapMessageIds.has(msgId)) continue;
        if (msgDate && msgDate < minTimestampMs) continue;
        const subject = String(msg.envelope?.subject || "");
        const fromStr = (msg.envelope?.from || []).map(f => `${f.name || ""} ${f.address || ""}`).join(" ");
        if (!/lagoslife|vatarverse|vatar|verification|code|2fa/i.test(`${subject} ${fromStr}`)) continue;
        const text = extractReadableEmailText(msg.source ? msg.source.toString("utf8") : "");
        const m = text.match(/\b(\d{6})\b/);
        if (m) candidates.push({ msgId, msgDate, code: m[1] });
      }
      if (!candidates.length) return null;
      candidates.sort((a, b) => b.msgDate - a.msgDate);
      usedImapMessageIds.add(candidates[0].msgId);
      if (usedImapMessageIds.size > 200) {
        const first = usedImapMessageIds.values().next().value;
        usedImapMessageIds.delete(first);
      }
      return candidates[0].code;
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => { });
  }
}

// =========================================================================
// PUBLIC INBOUND AUTO-2FA (SHARED GMAIL IMAP OR WEBHOOK) & SCROLLABLE HISTORY
// =========================================================================
const INBOUND_2FA_EMAIL = process.env.INBOUND_2FA_EMAIL || process.env.GMAIL_USER || "2efb694a039f4623b665@cloudmailin.net";
const syncedSharedImapIds = new Set();

function formatAliasEmail(aliasTag) {
  const [local, domain] = INBOUND_2FA_EMAIL.split("@");
  return `${local}+${aliasTag}@${domain}`;
}

function parseInboundAuto2faText(subject, combined) {
  const isGmailConfirm = /gmail|forwarding|confirmation/i.test(subject) || /google\.com/i.test(combined);
  let confirmLink = null;
  let confirmCode = null;
  let code = null;
  if (isGmailConfirm) {
    const linkM = combined.match(/https:\/\/(?:mail(?:-settings)?|isolated\.mail)\.google\.com[^\s"'<>]+/i);
    if (linkM) confirmLink = linkM[0];
    const codeM = combined.match(/confirmation\s*(?:code)?[:#\s]+(\d{6,12})/i) || combined.match(/\b(\d{8,10})\b/);
    if (codeM) confirmCode = codeM[1];
  } else {
    const m6 = combined.match(/\b(\d{6})\b/);
    if (m6) code = m6[1];
  }
  return { code, confirmCode, confirmLink };
}

async function syncSharedGmailInboxToAuto2fa() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) return;

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user, pass: String(pass).replace(/\s+/g, "") },
    logger: false
  });
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const total = client.mailbox?.exists || 0;
      if (total <= 0) return;
      const fromSeq = Math.max(1, total - 15);
      for await (const msg of client.fetch(`${fromSeq}:*`, { envelope: true, source: true })) {
        const msgId = msg.envelope?.messageId || `${msg.seq}:${msg.envelope?.date || ""}`;
        if (syncedSharedImapIds.has(msgId)) continue;
        const raw = msg.source ? msg.source.toString("utf8") : "";
        const headerBlock = raw.split(/\r?\n\r?\n/)[0] || "";
        const toMatches = [
          ...(msg.envelope?.to || []).map(t => t.address || ""),
          ...(headerBlock.match(/^(?:To|Delivered-To|X-Forwarded-To|Envelope-To):.*$/gmi) || [])
        ].join(" ");
        const aliasM = toMatches.match(/\+([a-z0-9_]+)@/i);
        if (!aliasM) continue;

        const subject = String(msg.envelope?.subject || "");
        const bodyText = extractReadableEmailText(raw);
        const { code, confirmCode, confirmLink } = parseInboundAuto2faText(subject, `${subject}\n${bodyText}`);
        if (code || confirmCode || confirmLink) {
          await saveInbound2faEmail({ aliasTag: aliasM[1].toLowerCase(), code, confirmCode, confirmLink });
          syncedSharedImapIds.add(msgId);
          if (syncedSharedImapIds.size > 300) {
            syncedSharedImapIds.delete(syncedSharedImapIds.values().next().value);
          }
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => { });
  }
}

app.post("/api/webhook/2fa", async (req, res) => {
  try {
    const body = req.body || {};
    const recipients = [
      body.envelope?.to,
      ...(Array.isArray(body.envelope?.recipients) ? body.envelope.recipients : []),
      body.headers?.to,
      body.headers?.To,
      body.to
    ].filter(Boolean).map(String);

    let aliasTag = null;
    for (const addr of recipients) {
      const m = addr.match(/\+([a-z0-9_]+)@/i);
      if (m) { aliasTag = m[1].toLowerCase(); break; }
    }

    const subject = String(body.headers?.subject || body.headers?.Subject || body.subject || "");
    const plain = String(body.plain || body.text || "");
    const html = String(body.html || "");
    const combined = `${subject}\n${plain}\n${html.replace(/<[^>]+>/g, " ")}`;
    const { code, confirmCode, confirmLink } = parseInboundAuto2faText(subject, combined);

    const saved = await saveInbound2faEmail({ aliasTag, code, confirmCode, confirmLink });
    console.log(`[Webhook:2FA] alias=${aliasTag} matched=${saved.matched} code=${code ? "***" : "none"} gmailConfirm=${Boolean(confirmCode || confirmLink)}`);
    return res.status(200).json({ ok: true, matched: saved.matched });
  } catch (err) {
    console.error("[Webhook:2FA] error:", err.message);
    return res.status(200).json({ ok: false });
  }
});

app.get("/api/client/auto2fa", async (req, res) => {
  const resolved = await resolveClientSession(req);
  if (!resolved) return res.status(401).json({ error: "Unauthenticated" });
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    await syncSharedGmailInboxToAuto2fa().catch(() => { });
  }
  const row = await getOrCreateAuto2faAlias(resolved.session.account.user);
  res.json({
    aliasTag: row.alias_tag,
    aliasEmail: formatAliasEmail(row.alias_tag),
    confirmCode: row.confirm_code || null,
    confirmLink: row.confirm_link || null,
    lastCodeAt: Number(row.last_code_at || 0),
    gmailConnected: Boolean(resolved.session.account.gmailUser && resolved.session.account.gmailAppPass),
    gmailUser: resolved.session.account.gmailUser || null
  });
});

app.post("/api/client/auto2fa/gmail", async (req, res) => {
  const resolved = await resolveClientSession(req);
  if (!resolved) return res.status(401).json({ error: "Unauthenticated" });
  const { token, session } = resolved;
  const gmailUser = String(req.body?.gmailUser || "").trim();
  const gmailAppPass = String(req.body?.gmailAppPass || "").replace(/\s+/g, "").trim();

  if (!gmailUser && !gmailAppPass) {
    delete session.account.gmailUser;
    delete session.account.gmailAppPass;
    saveClientSession(token, session).catch(() => { });
    return res.json({ success: true, gmailConnected: false, gmailUser: null });
  }
  if (!gmailUser || !gmailAppPass) {
    return res.status(400).json({ error: "Enter both your Gmail address and 16-character Google App Password." });
  }

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: gmailUser, pass: gmailAppPass },
    logger: false
  });
  try {
    await client.connect();
    await client.logout().catch(() => { });
  } catch (err) {
    return res.status(400).json({ error: `Gmail IMAP login failed: ${err.message}. Use a 16-char Google App Password (myaccount.google.com/apppasswords).` });
  }

  session.account.gmailUser = gmailUser;
  session.account.gmailAppPass = gmailAppPass;
  saveClientSession(token, session).catch(() => { });
  return res.json({ success: true, gmailConnected: true, gmailUser });
});

app.get("/api/client/history", async (req, res) => {
  const resolved = await resolveClientSession(req);
  if (!resolved) return res.status(401).json({ error: "Unauthenticated" });
  const data = await listUserHistory(resolved.session.account.user, 50);
  res.json(data);
});

// Client Stop Job
app.post("/api/client/stop", async (req, res) => {
  const resolvedAuth = await resolveClientSession(req);
  if (!resolvedAuth) return res.status(401).json({ error: "Unauthenticated" });
  const { jobId } = req.body;
  const session = resolvedAuth.session;
  const job = await findClientJobForUser(session, jobId);
  if (!job) return res.status(404).json({ error: "Job not found" });

  job.status = "CANCELLED";
  job.needsTwoStep = false;
  job.logs = job.logs || [];
  job.logs.push(`[${new Date().toLocaleTimeString()}] ⏹️ Transfer cancelled by user.`);
  if (activeJobs.has(jobId)) {
    activeJobs.get(jobId).cancelled = true;
    activeJobs.delete(jobId);
  }
  await upsertClientJob(session.account.user, job).catch(() => { });
  persistClientJob(job, session);
  res.json({ success: true, message: "Transfer cancelled", job });
});

// Client Dismiss Job
app.post("/api/client/dismiss", async (req, res) => {
  const resolved = await resolveClientSession(req);
  if (!resolved) return res.status(401).json({ error: "Unauthenticated" });
  const { jobId } = req.body;
  const { session } = resolved;
  const job = await findClientJobForUser(session, jobId);
  if (job) {
    if (job.status === "RUNNING" || job.status === "PAUSED" || job.status === "WAITING_2FA" || job.status === "SCHEDULED") {
      job.status = "CANCELLED";
      job.needsTwoStep = false;
      job.logs = job.logs || [];
      job.logs.push(`[${new Date().toLocaleTimeString()}] 🗑️ Transfer dismissed by user.`);
      await upsertClientJob(session.account.user, job).catch(() => { });
      persistClientJob(job, session);
    }
    if (activeJobs.has(jobId)) {
      activeJobs.get(jobId).cancelled = true;
      activeJobs.delete(jobId);
    }
    const idx = session.jobs.findIndex(j => j.id === jobId);
    if (idx !== -1) session.jobs.splice(idx, 1);
  }
  res.json({ success: true, message: "Job dismissed" });
});

// Client Logout
app.post("/api/client/logout", async (req, res) => {
  const resolved = await resolveClientSession(req);
  if (resolved) {
    const { token, session } = resolved;
    for (const j of session.jobs) {
      if (activeJobs.has(j.id)) activeJobs.get(j.id).cancelled = true;
      if (j.status === "RUNNING" || j.status === "WAITING_2FA" || j.status === "SCHEDULED") {
        j.status = "PAUSED";
        j.logs = j.logs || [];
        j.logs.push(`[${new Date().toLocaleTimeString()}] ⏸️ Paused on logout.`);
        await upsertClientJob(session.account.user, j).catch(() => { });
        persistClientJob(j, session);
      }
    }
    clientSessions.delete(token);
    deleteClientSession(token).catch(() => { });
  }
  res.json({ success: true, message: "Session wiped" });
});

// -------------------------------------------------------------
// LagosGist Private Fleet Command Center (/lagosgist)
// -------------------------------------------------------------
const BATCH_64_FILE = path.join(DATA_DIR, "batch_accounts_64_sessions.json");
const FLEET_ALL_FILE = path.join(DATA_DIR, "followers_fleet_all.json");
const gistJobs = [];
const activeGistWorkers = new Map();

app.get("/lagosgist", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.sendFile(path.join(PRIVATE_ADMIN_DIR, "lagosgist.html"));
});

app.post("/api/gist-bot/auth", (req, res) => {
  const { passcode } = req.body;
  if (!passcode || passcode !== ADMIN_PASSCODE) {
    return res.status(401).json({ error: "Invalid master passcode." });
  }
  const token = "adm_" + crypto.randomBytes(32).toString("hex");
  adminSessions.set(token, { createdAt: Date.now(), ip: req.ip });
  res.setHeader("Set-Cookie", `ll_admin_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
  res.json({ success: true, token });
});

const EXCLUDED_GIST_BOT_ACCOUNTS = new Set(["milespete"]);

async function loadCombinedGistFleet() {
  const mainAccs = await readJson(ACCOUNTS_FILE, []);
  const fleetAll = await readJson(FLEET_ALL_FILE, []);
  const batchAccs = await readJson(BATCH_64_FILE, []);
  const combined = [];
  const seen = new Set();

  for (const a of mainAccs) {
    const uname = (a.user || a.name || a.id || "").replace(/^@/, "").trim();
    const key = uname.toLowerCase();
    if (!uname || EXCLUDED_GIST_BOT_ACCOUNTS.has(key) || seen.has(key)) continue;
    seen.add(key);
    combined.push({
      username: uname,
      cookie: a.cookie || "",
      source: "registry"
    });
  }

  for (const f of fleetAll) {
    const uname = (f.username || f.user || "").replace(/^@/, "").trim();
    const key = uname.toLowerCase();
    if (!uname || EXCLUDED_GIST_BOT_ACCOUNTS.has(key) || seen.has(key)) continue;
    seen.add(key);
    combined.push({
      username: uname,
      cookie: f.cookie || "",
      source: "fleet"
    });
  }

  for (const b of batchAccs) {
    const uname = (b.username || "").replace(/^@/, "").trim();
    const key = uname.toLowerCase();
    if (!uname || EXCLUDED_GIST_BOT_ACCOUNTS.has(key) || seen.has(key)) continue;
    seen.add(key);
    combined.push({
      username: uname,
      password: b.password || "",
      cookie: b.cookie || "",
      source: "fleet64"
    });
  }

  return combined;
}

async function fetchAllGistPostsForUser(userId, authCookieOrCandidates, maxPosts = 200) {
  const candidateCookies = Array.isArray(authCookieOrCandidates)
    ? authCookieOrCandidates.map(a => (typeof a === "string" ? a : a.cookie)).filter(Boolean)
    : [authCookieOrCandidates].filter(Boolean);

  let allPosts = [];

  for (let cIdx = 0; cIdx < Math.min(candidateCookies.length, 6); cIdx++) {
    const activeCookie = candidateCookies[cIdx];
    allPosts = [];
    let before = null;
    let success = false;

    while (allPosts.length < maxPosts) {
      const url = `https://lagoslife.app/api/gist?feed=user&of=${encodeURIComponent(userId)}${before ? `&before=${before}` : ""}`;
      const res = await fetch(url, {
        headers: {
          cookie: activeCookie || "",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36",
          accept: "application/json, text/plain, */*"
        }
      });
      if (res.status === 401) break; // try next candidate cookie
      if (!res.ok) break;
      const data = await res.json().catch(() => ({}));
      if (!data.posts) break;
      success = true;
      if (data.posts.length === 0) break;

      allPosts.push(...data.posts);
      const last = data.posts[data.posts.length - 1];
      if (before === last.at) break;
      before = last.at;
      if (data.posts.length < 30) break;
    }

    if (success) break;
  }

  return allPosts.slice(0, maxPosts);
}

async function callGistApi(cookie, body) {
  const res = await fetch("https://lagoslife.app/api/gist", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie,
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36",
      origin: "https://lagoslife.app",
      referer: "https://lagoslife.app/"
    },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

app.get("/api/gist-bot/fleet", requireAdminAuth, async (req, res) => {
  const fleet = await loadCombinedGistFleet();
  const ready = fleet.filter(a => Boolean(a.cookie));
  res.json({
    totalAccounts: fleet.length,
    readyAccounts: ready.length,
    accounts: fleet.map(a => ({
      username: a.username,
      hasCookie: Boolean(a.cookie),
      source: a.source
    })),
    jobs: gistJobs.slice(0, 15)
  });
});

app.post("/api/gist-bot/refresh-fleet", requireAdminAuth, async (req, res) => {
  const batchAccs = await readJson(BATCH_64_FILE, []);
  let activeCount = 0;
  let reloggedCount = 0;

  for (const acc of batchAccs) {
    try {
      const meRes = await fetch("https://lagoslife.app/api/auth/me", {
        headers: { cookie: acc.cookie || "", "user-agent": "Mozilla/5.0" }
      });
      const meData = await meRes.json().catch(() => ({}));
      if (meRes.ok && meData.user) {
        activeCount++;
        continue;
      }

      if (acc.username && acc.password) {
        const loginRes = await fetch("https://lagoslife.app/api/auth/login", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://lagoslife.app",
            referer: "https://lagoslife.app/",
            "user-agent": "Mozilla/5.0"
          },
          body: JSON.stringify({ username: acc.username, password: acc.password })
        });
        if (loginRes.ok) {
          const setCookies = typeof loginRes.headers.getSetCookie === "function" ? loginRes.headers.getSetCookie() : [];
          const cookieStr = setCookies.map(c => c.split(";")[0]).join("; ");
          if (cookieStr) {
            acc.cookie = cookieStr;
            reloggedCount++;
            activeCount++;
          }
        }
      }
    } catch { }
  }

  await writeJson(BATCH_64_FILE, batchAccs);
  res.json({ success: true, activeCount, reloggedCount });
});

app.post("/api/gist-bot/inspect-user", requireAdminAuth, async (req, res) => {
  const { target } = req.body;
  if (!target) return res.status(400).json({ error: "Target @username or ID required" });

  const fleet = await loadCombinedGistFleet();
  const validCandidates = fleet.filter(a => Boolean(a.cookie));
  if (validCandidates.length === 0) {
    return res.status(400).json({ error: "No fleet accounts have active cookies" });
  }

  // Use fresh fleet cookies first
  const reversedCandidates = [...validCandidates].reverse();
  const authCookie = reversedCandidates[0]?.cookie || "";
  const resolved = await resolveTargetIdAsync(target, authCookie);
  if (!resolved || !resolved.id) {
    return res.status(404).json({ error: `Could not find player "${target}"` });
  }

  const posts = await fetchAllGistPostsForUser(resolved.id, reversedCandidates, 150);
  const resolvedUsername = posts[0]?.username || resolved.username || target.replace(/^@/, "");
  res.json({
    success: true,
    userId: resolved.id,
    username: resolvedUsername,
    posts
  });
});

app.post("/api/gist-bot/dominate-user", requireAdminAuth, async (req, res) => {
  const {
    target,
    accountLimit = 74,
    postLimit = "all",
    doFollow = true,
    doLike = true,
    doRegist = false,
    doComment = false,
    commentCount = 15,
    commentTargetMode = "spread",
    comments = []
  } = req.body;

  if (!target) return res.status(400).json({ error: "Target @username or ID required" });

  const fleet = (await loadCombinedGistFleet()).filter(a => a.cookie);
  if (fleet.length === 0) return res.status(400).json({ error: "No fleet accounts have active cookies" });

  const selectedAccounts = fleet.slice(0, Math.max(1, Number(accountLimit) || fleet.length));
  const resolved = await resolveTargetIdAsync(target, selectedAccounts[0].cookie);
  if (!resolved || !resolved.id) {
    return res.status(404).json({ error: `Could not resolve player "${target}"` });
  }

  const allPosts = await fetchAllGistPostsForUser(resolved.id, selectedAccounts, 200);
  const maxP = postLimit === "all" ? allPosts.length : Math.min(allPosts.length, Number(postLimit) || allPosts.length);
  const posts = allPosts.slice(0, maxP);
  const usernameLabel = allPosts[0]?.username || resolved.username || target.replace(/^@/, "");

  const jobId = `gist_dom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const job = {
    id: jobId,
    title: `🎯 Dominate @${usernameLabel} (${selectedAccounts.length} accs · ${posts.length} posts)`,
    status: "RUNNING",
    totalSteps: selectedAccounts.length,
    completedSteps: 0,
    stats: { follows: 0, likes: 0, regists: 0, comments: 0, posts: 0 },
    logs: [
      `[${new Date().toLocaleTimeString()}] 🚀 Launching Turbo Profile Domination on @${usernameLabel} (${resolved.id})`,
      `[${new Date().toLocaleTimeString()}] 📋 Discovered ${posts.length} posts. Armed ${selectedAccounts.length} accounts.`
    ]
  };

  gistJobs.unshift(job);
  const workerState = { cancelled: false };
  activeGistWorkers.set(jobId, workerState);

  (async () => {
    try {
      const CONCURRENCY = 15;
      let cursor = 0;

      while (cursor < selectedAccounts.length && !workerState.cancelled) {
        const chunkAccs = selectedAccounts.slice(cursor, cursor + CONCURRENCY);
        await Promise.all(
          chunkAccs.map(async (acc) => {
            if (workerState.cancelled) return;

            if (doFollow) {
              const fRes = await callGistApi(acc.cookie, { action: "follow", id: resolved.id, on: true });
              if (fRes.ok) job.stats.follows++;
            }

            if (doLike && posts.length > 0) {
              const batchSize = 10;
              for (let i = 0; i < posts.length; i += batchSize) {
                if (workerState.cancelled) break;
                const pSlice = posts.slice(i, i + batchSize);
                const results = await Promise.allSettled(
                  pSlice.map(p => callGistApi(acc.cookie, { action: "like", id: p.id, on: true }))
                );
                for (const r of results) {
                  if (r.status === "fulfilled" && r.value?.ok) job.stats.likes++;
                }
              }
            }

            if (doRegist && posts.length > 0) {
              const regSlice = posts.slice(0, Math.min(posts.length, 10));
              const results = await Promise.allSettled(
                regSlice.map(p => callGistApi(acc.cookie, { action: "regist", id: p.id, on: true }))
              );
              for (const r of results) {
                if (r.status === "fulfilled" && r.value?.ok) job.stats.regists++;
              }
            }

            job.completedSteps++;
            job.logs.push(`[${new Date().toLocaleTimeString()}] ⚡ @${acc.username}: Followed & liked ${posts.length} posts ✅`);
          })
        );
        cursor += chunkAccs.length;
      }

      // Optional Comments Wave
      if (doComment && posts.length > 0 && comments.length > 0 && !workerState.cancelled) {
        const totalCommentsToDrop = Math.min(Number(commentCount) || 15, selectedAccounts.length);
        job.logs.push(`[${new Date().toLocaleTimeString()}] 💬 Dropping ${totalCommentsToDrop} comments on @${usernameLabel}'s posts...`);

        for (let cIdx = 0; cIdx < totalCommentsToDrop; cIdx++) {
          if (workerState.cancelled) break;
          const acc = selectedAccounts[cIdx % selectedAccounts.length];
          const commentText = comments[cIdx % comments.length];

          let targetPost = posts[0];
          if (commentTargetMode === "top3") {
            targetPost = posts[cIdx % Math.min(3, posts.length)];
          } else if (commentTargetMode === "spread") {
            targetPost = posts[cIdx % posts.length];
          }

          if (targetPost && commentText) {
            const cRes = await callGistApi(acc.cookie, {
              action: "comment",
              id: targetPost.id,
              text: commentText
            });
            if (cRes.ok) {
              job.stats.comments++;
              job.logs.push(`[${new Date().toLocaleTimeString()}] 💬 @${acc.username} commented: "${commentText}"`);
            }
            await sleep(250);
          }
        }
      }

      job.status = workerState.cancelled ? "CANCELLED" : "COMPLETED";
      job.logs.push(
        `[${new Date().toLocaleTimeString()}] 🏁 Finished! +${job.stats.follows} Follows, +${job.stats.likes} Likes, +${job.stats.regists} Regists, +${job.stats.comments} Comments.`
      );
    } catch (err) {
      job.status = "CANCELLED";
      job.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Error: ${err.message}`);
    } finally {
      activeGistWorkers.delete(jobId);
    }
  })();

  res.json({ success: true, job });
});

app.post("/api/gist-bot/mass-post", requireAdminAuth, async (req, res) => {
  const { rawText, accountCount = 10, delayMs = 800, mode = "cycle" } = req.body;
  if (!rawText || !String(rawText).trim()) {
    return res.status(400).json({ error: "Post text required" });
  }

  const fleet = (await loadCombinedGistFleet()).filter(a => a.cookie);
  const selected = fleet.slice(0, Math.max(1, Math.min(Number(accountCount) || 10, fleet.length)));
  const lines = String(rawText).split("\n").map(s => s.trim()).filter(Boolean);

  const jobId = `gist_post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const job = {
    id: jobId,
    title: `📢 Mass Fleet Post (${selected.length} accounts)`,
    status: "RUNNING",
    totalSteps: selected.length,
    completedSteps: 0,
    stats: { follows: 0, likes: 0, regists: 0, comments: 0, posts: 0 },
    logs: [`[${new Date().toLocaleTimeString()}] 📢 Publishing Gist posts across ${selected.length} accounts...`]
  };

  gistJobs.unshift(job);
  const workerState = { cancelled: false };
  activeGistWorkers.set(jobId, workerState);

  (async () => {
    try {
      for (let i = 0; i < selected.length; i++) {
        if (workerState.cancelled) break;
        const acc = selected[i];

        let textToPost = String(rawText).trim();
        if (mode === "cycle" && lines.length > 0) {
          textToPost = lines[i % lines.length];
        } else if (mode === "random" && lines.length > 0) {
          textToPost = lines[Math.floor(Math.random() * lines.length)];
        }

        let pRes = await callGistApi(acc.cookie, {
          action: "post",
          text: textToPost,
          chip: null
        });
        for (let r = 1; r <= 3 && !pRes.ok && (pRes.status === 429 || pRes.status >= 500); r++) {
          await sleep(1800 * r);
          pRes = await callGistApi(acc.cookie, {
            action: "post",
            text: textToPost,
            chip: null
          });
        }

        job.completedSteps++;
        if (pRes.ok) {
          job.stats.posts++;
          job.logs.push(`[${new Date().toLocaleTimeString()}] ✅ @${acc.username} posted: "${textToPost.slice(0, 50)}"`);
        } else {
          job.logs.push(`[${new Date().toLocaleTimeString()}] ⚠️ @${acc.username} failed (${pRes.status}): ${pRes.data?.error || "Error"}`);
        }

        if (Number(delayMs) > 0 && i < selected.length - 1 && !workerState.cancelled) {
          await sleep(Number(delayMs));
        }
      }

      job.status = workerState.cancelled ? "CANCELLED" : "COMPLETED";
      job.logs.push(`[${new Date().toLocaleTimeString()}] 🏁 Mass Posting Complete! ${job.stats.posts}/${selected.length} posts published.`);
    } catch (err) {
      job.status = "CANCELLED";
      job.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Error: ${err.message}`);
    } finally {
      activeGistWorkers.delete(jobId);
    }
  })();

  res.json({ success: true, job });
});

app.post("/api/gist-bot/single-post-raid", requireAdminAuth, async (req, res) => {
  const { postId, likeCount = 70, commentCount = 10, doLike = true, doRegist = true, comments = [] } = req.body;
  if (!postId || !String(postId).trim()) {
    return res.status(400).json({ error: "Target Post ID required" });
  }

  const cleanPostId = String(postId).trim();
  const fleet = (await loadCombinedGistFleet()).filter(a => a.cookie);
  const likeAccs = fleet.slice(0, Math.max(1, Math.min(Number(likeCount) || 70, fleet.length)));
  const commentAccs = fleet.slice(0, Math.max(0, Math.min(Number(commentCount) || 0, fleet.length)));

  const jobId = `gist_raid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const job = {
    id: jobId,
    title: `💥 Post Raid (${cleanPostId.slice(0, 10)}...)`,
    status: "RUNNING",
    totalSteps: likeAccs.length + commentAccs.length,
    completedSteps: 0,
    stats: { follows: 0, likes: 0, regists: 0, comments: 0, posts: 0 },
    logs: [`[${new Date().toLocaleTimeString()}] 💥 Raiding Post ${cleanPostId} with ${likeAccs.length} accounts...`]
  };

  gistJobs.unshift(job);
  const workerState = { cancelled: false };
  activeGistWorkers.set(jobId, workerState);

  (async () => {
    try {
      const batchSize = 10;
      for (let i = 0; i < likeAccs.length; i += batchSize) {
        if (workerState.cancelled) break;
        const slice = likeAccs.slice(i, i + batchSize);
        await Promise.all(
          slice.map(async (acc) => {
            if (doLike) {
              const r = await callGistApi(acc.cookie, { action: "like", id: cleanPostId, on: true });
              if (r.ok) job.stats.likes++;
            }
            if (doRegist) {
              const r2 = await callGistApi(acc.cookie, { action: "regist", id: cleanPostId, on: true });
              if (r2.ok) job.stats.regists++;
            }
            job.completedSteps++;
          })
        );
      }

      if (commentAccs.length > 0 && comments.length > 0 && !workerState.cancelled) {
        for (let i = 0; i < commentAccs.length; i++) {
          if (workerState.cancelled) break;
          const acc = commentAccs[i];
          const text = comments[i % comments.length];
          const r = await callGistApi(acc.cookie, { action: "comment", id: cleanPostId, text });
          if (r.ok) {
            job.stats.comments++;
            job.logs.push(`[${new Date().toLocaleTimeString()}] 💬 @${acc.username}: "${text}"`);
          }
          job.completedSteps++;
          await sleep(200);
        }
      }

      job.status = workerState.cancelled ? "CANCELLED" : "COMPLETED";
      job.logs.push(`[${new Date().toLocaleTimeString()}] 🏁 Post Raid Done! +${job.stats.likes} Likes, +${job.stats.regists} Regists, +${job.stats.comments} Comments.`);
    } catch (err) {
      job.status = "CANCELLED";
      job.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Error: ${err.message}`);
    } finally {
      activeGistWorkers.delete(jobId);
    }
  })();

  res.json({ success: true, job });
});

app.post("/api/gist-bot/stop-job", requireAdminAuth, (req, res) => {
  const { jobId } = req.body;
  if (activeGistWorkers.has(jobId)) {
    activeGistWorkers.get(jobId).cancelled = true;
    activeGistWorkers.delete(jobId);
  }
  const j = gistJobs.find(x => x.id === jobId);
  if (j) {
    j.status = "CANCELLED";
    j.logs.push(`[${new Date().toLocaleTimeString()}] 🛑 Operation stopped by user.`);
  }
  res.json({ success: true });
});

// -------------------------------------------------------------
// DM & Contact List (CL) Hub Endpoints
// -------------------------------------------------------------
app.post("/api/gist-bot/scan-dms", requireAdminAuth, async (req, res) => {
  try {
    const { account = "milespete" } = req.body;
    const fleet = await loadCombinedGistFleet();

    if (account === "fleet_all") {
      const activeFleet = fleet.filter(a => a.cookie).slice(0, 100);
      const accountsSummary = [];
      let totalUnread = 0;
      let totalContacts = 0;

      const CONCURRENCY = 10;
      let ptr = 0;
      async function worker() {
        while (ptr < activeFleet.length) {
          const acc = activeFleet[ptr++];
          try {
            const mRes = await fetch("https://lagoslife.app/api/messages", {
              headers: { cookie: acc.cookie, "user-agent": "Mozilla/5.0", accept: "application/json" }
            });
            if (mRes.ok) {
              const data = await mRes.json().catch(() => ({}));
              const threads = data.threads || [];
              const unread = threads.reduce((sum, t) => sum + (t.unread || 0), 0);
              if (threads.length > 0 || unread > 0) {
                totalContacts += threads.length;
                totalUnread += unread;
                accountsSummary.push({
                  username: acc.username,
                  totalThreads: threads.length,
                  unreadCount: unread,
                  topThread: threads[0]?.username || null
                });
              }
            }
          } catch { }
        }
      }
      await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

      return res.json({
        success: true,
        mode: "fleet_all",
        totalAccountsScanned: activeFleet.length,
        accountsWithDMs: accountsSummary.length,
        totalContacts,
        totalUnread,
        accounts: accountsSummary
      });
    }

    // Single account scan (e.g. milespete)
    const targetUname = account.replace(/^@/, "").trim().toLowerCase();
    const acc = fleet.find(a => (a.username || "").toLowerCase() === targetUname && a.cookie);
    if (!acc) {
      return res.status(404).json({ error: `Account @${account} not found or has no active session.` });
    }

    const mRes = await fetch("https://lagoslife.app/api/messages", {
      headers: { cookie: acc.cookie, "user-agent": "Mozilla/5.0", accept: "application/json" }
    });

    if (!mRes.ok) {
      return res.status(mRes.status).json({ error: `LagosLife returned HTTP ${mRes.status}` });
    }

    const data = await mRes.json().catch(() => ({}));
    const rawThreads = data.threads || [];
    let unreadCount = 0;

    const threads = rawThreads.map(t => {
      const uCount = t.unread || 0;
      unreadCount += uCount;
      return {
        id: t.id,
        username: t.username || t.name || t.id,
        name: t.name || t.username || "Player",
        unread: uCount,
        online: !!t.online,
        from: t.from || "lagos",
        at: t.at || Date.now(),
        last: t.last ? { body: t.last.body || "", mine: !!t.last.mine } : null
      };
    });

    threads.sort((a, b) => (b.unread - a.unread) || (b.at - a.at));

    res.json({
      success: true,
      mode: "single",
      account: acc.username,
      totalThreads: threads.length,
      unreadCount,
      threads
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/gist-bot/send-dm", requireAdminAuth, async (req, res) => {
  try {
    const { senderAccount = "milespete", toUserId, body } = req.body;
    if (!toUserId || !body) {
      return res.status(400).json({ error: "Recipient User ID and message body required." });
    }

    const fleet = await loadCombinedGistFleet();
    const targetUname = senderAccount.replace(/^@/, "").trim().toLowerCase();
    const sender = fleet.find(a => (a.username || "").toLowerCase() === targetUname && a.cookie);
    if (!sender) {
      return res.status(404).json({ error: `Sender @${senderAccount} session not found.` });
    }

    const resp = await fetch("https://lagoslife.app/api/messages", {
      method: "POST",
      headers: {
        cookie: sender.cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ to: toUserId, body: String(body).trim() })
    });

    const data = await resp.json().catch(() => ({}));
    res.json({ success: resp.ok, status: resp.status, data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/gist-bot/broadcast-dms", requireAdminAuth, async (req, res) => {
  try {
    const {
      senderMode = "single",
      senderAccount = "milespete",
      targetFilter = "all",
      messageText,
      delayMs = 250
    } = req.body;

    if (!messageText || !String(messageText).trim()) {
      return res.status(400).json({ error: "Broadcast message text cannot be empty." });
    }

    const fleet = await loadCombinedGistFleet();
    const cleanMsg = String(messageText).trim();

    const jobId = `dm_bcast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const job = {
      id: jobId,
      title: `💬 DM Broadcast (${senderMode === "single" ? `@${senderAccount} CL` : "All Fleet CLs"})`,
      status: "RUNNING",
      totalSteps: 0,
      completedSteps: 0,
      stats: { sent: 0, failed: 0, total: 0 },
      logs: [
        `[${new Date().toLocaleTimeString()}] 🚀 Launching Contact List (CL) Multi-Message Broadcast...`,
        `[${new Date().toLocaleTimeString()}] 📝 Message: "${cleanMsg.slice(0, 60)}${cleanMsg.length > 60 ? "..." : ""}"`
      ]
    };

    gistJobs.unshift(job);
    const workerState = { cancelled: false };
    activeGistWorkers.set(jobId, workerState);

    (async () => {
      try {
        if (senderMode === "single") {
          const targetUname = senderAccount.replace(/^@/, "").trim().toLowerCase();
          const sender = fleet.find(a => (a.username || "").toLowerCase() === targetUname && a.cookie);
          if (!sender) {
            job.status = "CANCELLED";
            job.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Sender @${senderAccount} cookie not found.`);
            return;
          }

          const mRes = await fetch("https://lagoslife.app/api/messages", {
            headers: { cookie: sender.cookie, "user-agent": "Mozilla/5.0", accept: "application/json" }
          });
          const mData = await mRes.json().catch(() => ({}));
          let targets = mData.threads || [];
          if (targetFilter === "unread_only") {
            targets = targets.filter(t => (t.unread || 0) > 0);
          }

          job.totalSteps = targets.length;
          job.stats.total = targets.length;
          job.logs.push(`[${new Date().toLocaleTimeString()}] 📋 Armed ${targets.length} contacts from @${sender.username}'s Contact List.`);

          for (const target of targets) {
            if (workerState.cancelled) break;
            const personalizedMsg = cleanMsg
              .replace(/\{username\}/gi, target.username || "friend")
              .replace(/\{name\}/gi, target.name || target.username || "friend");

            try {
              const sRes = await fetch("https://lagoslife.app/api/messages", {
                method: "POST",
                headers: {
                  cookie: sender.cookie,
                  "content-type": "application/json",
                  "accept": "application/json",
                  "user-agent": "Mozilla/5.0"
                },
                body: JSON.stringify({ to: target.id, body: personalizedMsg })
              });
              if (sRes.ok) {
                job.stats.sent++;
                job.logs.push(`[${new Date().toLocaleTimeString()}] ✉️ Sent to @${target.username || target.id}`);
              } else {
                job.stats.failed++;
              }
            } catch {
              job.stats.failed++;
            }
            job.completedSteps++;
            await sleep(Math.max(100, Number(delayMs) || 250));
          }
        } else {
          const activeAccounts = fleet.filter(a => a.cookie).slice(0, 500);
          job.logs.push(`[${new Date().toLocaleTimeString()}] 🌐 Scanning contact lists across ${activeAccounts.length} fleet accounts...`);

          let totalDispatched = 0;
          for (const sender of activeAccounts) {
            if (workerState.cancelled) break;
            try {
              const mRes = await fetch("https://lagoslife.app/api/messages", {
                headers: { cookie: sender.cookie, "user-agent": "Mozilla/5.0", accept: "application/json" }
              });
              if (!mRes.ok) continue;
              const mData = await mRes.json().catch(() => ({}));
              let contacts = mData.threads || [];
              if (targetFilter === "unread_only") {
                contacts = contacts.filter(t => (t.unread || 0) > 0);
              }
              for (const c of contacts) {
                if (workerState.cancelled) break;
                const personalizedMsg = cleanMsg
                  .replace(/\{username\}/gi, c.username || "friend")
                  .replace(/\{name\}/gi, c.name || c.username || "friend");

                const sRes = await fetch("https://lagoslife.app/api/messages", {
                  method: "POST",
                  headers: {
                    cookie: sender.cookie,
                    "content-type": "application/json",
                    "accept": "application/json",
                    "user-agent": "Mozilla/5.0"
                  },
                  body: JSON.stringify({ to: c.id, body: personalizedMsg })
                });
                if (sRes.ok) {
                  job.stats.sent++;
                  totalDispatched++;
                  if (totalDispatched % 10 === 0) {
                    job.logs.push(`[${new Date().toLocaleTimeString()}] ✉️ @${sender.username} -> @${c.username || c.id} (Total: ${job.stats.sent})`);
                  }
                } else {
                  job.stats.failed++;
                }
                job.completedSteps++;
                await sleep(Math.max(100, Number(delayMs) || 200));
              }
            } catch { }
          }
        }

        job.status = workerState.cancelled ? "CANCELLED" : "COMPLETED";
        job.logs.push(`[${new Date().toLocaleTimeString()}] 🏁 Broadcast Finished! Sent: ${job.stats.sent}, Failed: ${job.stats.failed}.`);
      } catch (err) {
        job.status = "CANCELLED";
        job.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Broadcast Error: ${err.message}`);
      } finally {
        activeGistWorkers.delete(jobId);
      }
    })();

    res.json({ success: true, job });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// VIP Party & Venue Ops Endpoints
// -------------------------------------------------------------
app.post("/api/gist-bot/party-door-control", requireAdminAuth, async (req, res) => {
  try {
    const { host = "milespete", door = "open", cap = 50 } = req.body;
    const fleet = await loadCombinedGistFleet();
    const targetUname = host.replace(/^@/, "").trim().toLowerCase();
    const hostAcc = fleet.find(a => (a.username || "").toLowerCase() === targetUname && a.cookie);
    if (!hostAcc) return res.status(404).json({ error: `Host @${host} cookie not found.` });

    const resp = await fetch("https://lagoslife.app/api/homes/door", {
      method: "POST",
      headers: {
        cookie: hostAcc.cookie,
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify({ door, cap: Number(cap) || 50 })
    });
    const data = await resp.json().catch(() => ({}));
    res.json({ success: resp.ok, status: resp.status, data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/gist-bot/party-status", requireAdminAuth, async (req, res) => {
  try {
    const { host = "milespete" } = req.body;
    const fleet = await loadCombinedGistFleet();
    const targetUname = host.replace(/^@/, "").trim().toLowerCase();
    const hostAcc = fleet.find(a => (a.username || "").toLowerCase() === targetUname && a.cookie);
    if (!hostAcc) return res.status(404).json({ error: `Host @${host} cookie not found.` });

    const doorRes = await fetch("https://lagoslife.app/api/homes/door", {
      headers: { cookie: hostAcc.cookie, accept: "application/json" }
    });
    const doorData = await doorRes.json().catch(() => ({}));

    // Resolve host UID
    const resolved = await resolveTargetIdAsync(targetUname, hostAcc.cookie);
    let roomData = {};
    if (resolved && resolved.id) {
      const roomRes = await fetch(`https://lagoslife.app/api/room?host=${encodeURIComponent(resolved.id)}&since=0`, {
        headers: { cookie: hostAcc.cookie, accept: "application/json" }
      });
      roomData = await roomRes.json().catch(() => ({}));
    }

    res.json({
      success: true,
      door: doorData,
      messages: roomData.messages || [],
      guestCount: (roomData.messages || []).length
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/gist-bot/party-swarm", requireAdminAuth, async (req, res) => {
  try {
    const { hostTarget = "milespete", guestCount = 50, chatMessage = "We outside tonight! 🥂🔥" } = req.body;
    const fleet = await loadCombinedGistFleet();
    const activeFleet = fleet.filter(a => a.cookie);
    if (activeFleet.length === 0) return res.status(400).json({ error: "No active fleet accounts." });

    const resolved = await resolveTargetIdAsync(hostTarget, activeFleet[0].cookie);
    if (!resolved || !resolved.id) return res.status(404).json({ error: `Could not resolve host ${hostTarget}` });

    const count = Math.min(Number(guestCount) || 50, activeFleet.length);
    const selectedGuests = activeFleet.filter(a => (a.username || "").toLowerCase() !== resolved.username.toLowerCase()).slice(0, count);

    const jobId = `party_swarm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const job = {
      id: jobId,
      title: `🎉 VIP Party Swarm (${selectedGuests.length} Guests -> @${resolved.username})`,
      status: "RUNNING",
      totalSteps: selectedGuests.length,
      completedSteps: 0,
      stats: { joined: 0, knocked: 0, chatted: 0, failed: 0 },
      logs: [
        `[${new Date().toLocaleTimeString()}] 🚀 Deploying ${selectedGuests.length} Fleet Guests to @${resolved.username}'s venue...`,
        `[${new Date().toLocaleTimeString()}] 📍 Host UID: ${resolved.id}`
      ]
    };

    gistJobs.unshift(job);
    const workerState = { cancelled: false };
    activeGistWorkers.set(jobId, workerState);

    (async () => {
      try {
        const CONCURRENCY = 10;
        let ptr = 0;

        async function guestWorker() {
          while (ptr < selectedGuests.length && !workerState.cancelled) {
            const guest = selectedGuests[ptr++];
            try {
              // 1. Visit / enter house
              const vRes = await fetch(`https://lagoslife.app/api/homes/${encodeURIComponent(resolved.id)}`, {
                headers: { cookie: guest.cookie, accept: "application/json", "user-agent": "Mozilla/5.0" }
              });

              if (vRes.ok) {
                job.stats.joined++;
                // 2. Chat in room if entered
                if (chatMessage && chatMessage.trim()) {
                  await fetch("https://lagoslife.app/api/room", {
                    method: "POST",
                    headers: { cookie: guest.cookie, "content-type": "application/json", accept: "application/json", "user-agent": "Mozilla/5.0" },
                    body: JSON.stringify({ host: resolved.id, text: chatMessage.trim() })
                  });
                  job.stats.chatted++;
                }
                job.logs.push(`[${new Date().toLocaleTimeString()}] 🚪 @${guest.username} entered the party room ✅`);
              } else {
                // If house requires knock, send knock
                const kRes = await fetch(`https://lagoslife.app/api/homes/${encodeURIComponent(resolved.id)}/knock`, {
                  method: "POST",
                  headers: { cookie: guest.cookie, accept: "application/json", "user-agent": "Mozilla/5.0" }
                });
                if (kRes.ok) {
                  job.stats.knocked++;
                  job.logs.push(`[${new Date().toLocaleTimeString()}] ✊ @${guest.username} knocked at the door`);
                } else {
                  job.stats.failed++;
                }
              }
            } catch {
              job.stats.failed++;
            }
            job.completedSteps++;
            await sleep(150);
          }
        }

        await Promise.all(Array.from({ length: CONCURRENCY }, () => guestWorker()));
        job.status = workerState.cancelled ? "CANCELLED" : "COMPLETED";
        job.logs.push(`[${new Date().toLocaleTimeString()}] 🏁 Party Swarm Finished: ${job.stats.joined} entered, ${job.stats.knocked} knocked.`);
      } catch (err) {
        job.status = "CANCELLED";
        job.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Swarm Error: ${err.message}`);
      } finally {
        activeGistWorkers.delete(jobId);
      }
    })();

    res.json({ success: true, job });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Viral Trending Topic / Hashtag Fabricator
// -------------------------------------------------------------
app.post("/api/gist-bot/create-trend", requireAdminAuth, async (req, res) => {
  try {
    const {
      hashtag = "#MilesPeteParty",
      postCount = 15,
      raidLikes = 30,
      customContext = "Lagos nightlife and high-energy luxury lifestyle"
    } = req.body;

    if (!hashtag || !String(hashtag).trim()) {
      return res.status(400).json({ error: "Hashtag or trend topic cannot be empty." });
    }

    const cleanTag = String(hashtag).trim().startsWith("#") ? String(hashtag).trim() : `#${String(hashtag).trim()}`;
    const fleet = await loadCombinedGistFleet();
    const activeFleet = fleet.filter(a => a.cookie);

    const numPosts = Math.min(Number(postCount) || 15, Math.floor(activeFleet.length / 2));
    const posterAccounts = activeFleet.slice(0, numPosts);
    const likerArmada = activeFleet.slice(numPosts);

    const TEMPLATES = [
      `Nobody parties in Lagos like this honestly 🥂🔥 ${cleanTag}`,
      `Lagos is too active tonight wallahi! Who else is live? 🍾✨ ${cleanTag}`,
      `The energy is unmatched right now! Big moves only 👑 ${cleanTag}`,
      `If you're not locked in right now where are you even at? 😂🥂 ${cleanTag}`,
      `Capacity choke!! Pure luxury doings in the city tonight 💸🌊 ${cleanTag}`,
      `Certified Lagosian energy! Certified vibe on 1000% 🚀🔥 ${cleanTag}`,
      `Omo this night is legendary already! Best vibes only 💯✨ ${cleanTag}`,
      `Nothing but respect for the 001 of Lagos! Talk and do doings 🦁🥂 ${cleanTag}`,
      `Lagos tonight is pure madness! We outside till morning 🌙🍾 ${cleanTag}`,
      `Who get this Lagos na we get am! Pure steeze and elegance 💅✨ ${cleanTag}`
    ];

    const jobId = `trend_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const job = {
      id: jobId,
      title: `📈 Viral Trend Maker (${cleanTag} on ${posterAccounts.length} Accounts)`,
      status: "RUNNING",
      totalSteps: posterAccounts.length,
      completedSteps: 0,
      stats: { posts: 0, likes: 0, regists: 0, failed: 0 },
      logs: [
        `[${new Date().toLocaleTimeString()}] 🚀 Fabricating Global Trend: "${cleanTag}" across ${posterAccounts.length} accounts...`,
        `[${new Date().toLocaleTimeString()}] 🛡️ Liker Armada: ${likerArmada.length} accounts armed for automatic trending raids.`
      ]
    };

    gistJobs.unshift(job);
    const workerState = { cancelled: false };
    activeGistWorkers.set(jobId, workerState);

    (async () => {
      try {
        for (let i = 0; i < posterAccounts.length; i++) {
          if (workerState.cancelled) break;
          const poster = posterAccounts[i];
          const postText = TEMPLATES[i % TEMPLATES.length];

          try {
            const pRes = await fetch("https://lagoslife.app/api/gist", {
              method: "POST",
              headers: {
                cookie: poster.cookie,
                "content-type": "application/json",
                accept: "application/json",
                "user-agent": "Mozilla/5.0"
              },
              body: JSON.stringify({ body: postText })
            });

            if (pRes.ok) {
              const pData = await pRes.json().catch(() => ({}));
              const postId = pData.post?.id || pData.id;
              job.stats.posts++;
              job.logs.push(`[${new Date().toLocaleTimeString()}] 📢 @${poster.username} posted: "${postText.slice(0, 45)}..."`);

              // Raid this new post immediately with liker armada
              if (postId && raidLikes > 0) {
                const raidBatch = likerArmada.slice(0, Math.min(Number(raidLikes) || 30, likerArmada.length));
                for (const liker of raidBatch) {
                  if (workerState.cancelled) break;
                  try {
                    await fetch("https://lagoslife.app/api/gist", {
                      method: "POST",
                      headers: { cookie: liker.cookie, "content-type": "application/json", accept: "application/json", "user-agent": "Mozilla/5.0" },
                      body: JSON.stringify({ op: "like", post: postId })
                    });
                    job.stats.likes++;
                  } catch { }
                  await sleep(40);
                }
                job.logs.push(`[${new Date().toLocaleTimeString()}] ❤️ Raided post ${postId} with ${raidBatch.length} likes.`);
              }
            } else {
              job.stats.failed++;
            }
          } catch {
            job.stats.failed++;
          }
          job.completedSteps++;
          await sleep(250);
        }

        job.status = workerState.cancelled ? "CANCELLED" : "COMPLETED";
        job.logs.push(`[${new Date().toLocaleTimeString()}] 🏁 Trend Maker Complete! Posts: ${job.stats.posts}, Likes: ${job.stats.likes}.`);
      } catch (err) {
        job.status = "CANCELLED";
        job.logs.push(`[${new Date().toLocaleTimeString()}] ❌ Trend Error: ${err.message}`);
      } finally {
        activeGistWorkers.delete(jobId);
      }
    })();

    res.json({ success: true, job });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// ISOLATED CLIENT PANEL: LAGOS GIST STUDIO (/gist-studio)
// Dedicated 1,000-account pool with strict session & data isolation.
// =========================================================================

let cachedStudioFleet = null;

async function loadStudioFleet(profile = STUDIO_PROFILES.pro) {
  if (profile.cachedFleet && profile.cachedFleet.length > 0) return profile.cachedFleet;
  try {
    const raw = JSON.parse(await fs.readFile(profile.fleetFile, "utf8"));
    const list = Array.isArray(raw) ? raw : [];
    profile.cachedFleet = list.filter(a => a && a.username && (a.cookie || a.password));
    return profile.cachedFleet;
  } catch (err) {
    console.error(`[GistStudio:${profile.id}] Failed to load fleet:`, err.message);
    return [];
  }
}

async function saveStudioFleet(fleet, profile = STUDIO_PROFILES.pro) {
  try {
    await fs.writeFile(profile.fleetFile, JSON.stringify(fleet, null, 2), "utf8");
  } catch (err) {
    console.error(`[GistStudio:${profile.id}] Failed to save refreshed fleet:`, err.message);
  }
}

function resolveRequestedStudioPortal(req) {
  const headerPortal = String(req.headers["x-studio-portal"] || "").trim().toLowerCase();
  if (headerPortal === "vip" || headerPortal === "pro") return headerPortal;
  const bodyPortal = String(req.body?.portal || "").trim().toLowerCase();
  if (bodyPortal === "vip" || bodyPortal === "pro") return bodyPortal;
  const ref = String(req.headers.referer || "").toLowerCase();
  if (ref.includes("/gist-vip")) return "vip";
  return "pro";
}

const STUDIO_TOKEN_TTL_MS = 7 * 24 * 3600 * 1000;
const revokedStudioTokens = new Set();

function getStudioTokenSecret() {
  return (
    process.env.STUDIO_SESSION_SECRET ||
    process.env.SESSION_SECRET ||
    `${GIST_STUDIO_PASSCODE}:${GIST_VIP_PASSCODE}:ll-studio-v1`
  );
}

function signStudioToken(portal) {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      portal,
      iat: now,
      exp: now + STUDIO_TOKEN_TTL_MS,
      jti: crypto.randomBytes(8).toString("hex")
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getStudioTokenSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyStudioToken(token) {
  if (!token || typeof token !== "string" || revokedStudioTokens.has(token)) return null;
  if (gistStudioSessions.has(token)) return gistStudioSessions.get(token);

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;

  const expectedSig = crypto.createHmac("sha256", getStudioTokenSecret()).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data || (data.portal !== "pro" && data.portal !== "vip")) return null;
    if (!Number.isFinite(data.exp) || data.exp <= Date.now()) return null;
    return { studioId: data.portal, createdAt: data.iat || Date.now() };
  } catch {
    return null;
  }
}

function checkGistStudioAuth(req) {
  const cookies = parseCookies(req);
  const requestedPortal = resolveRequestedStudioPortal(req);
  const portalCookieName = `ll_studio_session_${requestedPortal}`;
  const candidates = [
    req.headers["x-studio-token"],
    cookies[portalCookieName],
    cookies.ll_studio_session
  ].filter(Boolean);

  for (const token of candidates) {
    const sess = verifyStudioToken(token);
    if (sess && sess.studioId === requestedPortal) {
      return sess;
    }
  }
  return null;
}

function requireGistStudioAuth(req, res, next) {
  const sess = checkGistStudioAuth(req);
  if (!sess) {
    return res.status(401).json({ error: "Studio authentication required." });
  }
  req.studioProfile = STUDIO_PROFILES[sess.studioId] || STUDIO_PROFILES.pro;
  next();
}

function logStudioJob(job, message) {
  const stamp = new Date().toLocaleTimeString("en-GB", { hour12: false });
  job.logs.push(`[${stamp}] ${message}`);
  if (job.logs.length > 120) {
    job.logs = job.logs.slice(-120);
  }
}

function createStudioJob(title, totalSteps, initialMessage, profile = STUDIO_PROFILES.pro) {
  const id = "st_" + crypto.randomBytes(6).toString("hex");
  const job = {
    id,
    title,
    status: "RUNNING",
    totalSteps: Math.max(1, totalSteps),
    completedSteps: 0,
    stats: { posts: 0, likes: 0, regists: 0, follows: 0, comments: 0, refreshed: 0, failed: 0 },
    logs: [],
    createdAt: Date.now()
  };
  logStudioJob(job, initialMessage);
  profile.jobs.unshift(job);
  if (profile.jobs.length > 25) profile.jobs.length = 25;
  const worker = { cancelRequested: false };
  activeStudioWorkers.set(id, worker);
  return { job, worker };
}

function finishStudioJob(job, worker) {
  activeStudioWorkers.delete(job.id);
  if (worker.cancelRequested) {
    job.status = "CANCELLED";
    logStudioJob(job, "[STOPPED] Campaign cancelled by operator.");
  } else {
    job.status = "COMPLETED";
    logStudioJob(job, "[DONE] Campaign completed.");
  }
}

async function reloginStudioAccount(acc) {
  if (!acc || !acc.username || !acc.password) return null;
  try {
    const loginRes = await fetch("https://lagoslife.app/api/auth/login", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "origin": "https://lagoslife.app",
        "referer": "https://lagoslife.app/",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
      },
      body: JSON.stringify({ username: acc.username, password: acc.password })
    });
    if (!loginRes.ok) return null;
    const setCookies = typeof loginRes.headers.getSetCookie === "function" ? loginRes.headers.getSetCookie() : [];
    const cookieStr = setCookies.map(c => c.split(";")[0]).filter(Boolean).join("; ");
    if (!cookieStr) return null;
    acc.cookie = cookieStr;
    return cookieStr;
  } catch {
    return null;
  }
}

async function executeStudioGistAction(acc, body) {
  let res = await callGistApi(acc.cookie, body);
  if ((!res || !res.ok) && (res?.status === 401 || /login|auth|session/i.test(res?.data?.error || ""))) {
    const newCookie = await reloginStudioAccount(acc);
    if (newCookie) {
      res = await callGistApi(newCookie, body);
    }
  }
  for (let retry = 1; retry <= 4; retry++) {
    if (res && res.ok) break;
    if (res?.status === 429 || res?.status >= 500 || res?.status === 0) {
      await sleep(1800 * retry + Math.floor(Math.random() * 600));
      res = await callGistApi(acc.cookie, body);
    } else {
      break;
    }
  }
  return res;
}

async function runStudioBatched(items, concurrency, worker, fn, delayBetweenBatchesMs = 140) {
  for (let i = 0; i < items.length; i += concurrency) {
    if (worker.cancelRequested) break;
    const slice = items.slice(i, i + concurrency);
    await Promise.all(slice.map((item, offset) => fn(item, i + offset)));
    if (!worker.cancelRequested && i + concurrency < items.length) {
      await waitInterval(delayBetweenBatchesMs);
    }
  }
}

function pickStudioSlice(fleet, count) {
  const ready = fleet.filter(a => Boolean(a.cookie));
  const limit = Math.min(ready.length, Math.max(1, Number(count) || 100));
  return ready.slice(0, limit);
}

app.get(["/gist-studio", "/gist-studio/", "/gist-vip", "/gist-vip/"], (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.sendFile(path.join(GIST_STUDIO_DIR, "index.html"));
});

app.post("/api/gist-studio/auth", (req, res) => {
  const ip = req.ip || req.connection?.remoteAddress || "unknown";
  const tracker = studioLoginAttempts.get(ip) || { count: 0, lockedUntil: 0 };
  if (tracker.lockedUntil > Date.now()) {
    const waitSec = Math.ceil((tracker.lockedUntil - Date.now()) / 1000);
    return res.status(429).json({ error: `Too many failed attempts. Wait ${waitSec}s.` });
  }

  const portal = resolveRequestedStudioPortal(req);
  const profile = STUDIO_PROFILES[portal];
  const passcode = String(req.body?.passcode || "").trim();
  if (!passcode || passcode !== profile.passcode) {
    tracker.count += 1;
    if (tracker.count >= 10) {
      tracker.lockedUntil = Date.now() + 5 * 60 * 1000;
      tracker.count = 0;
    }
    studioLoginAttempts.set(ip, tracker);
    return res.status(401).json({ error: "Invalid Studio passcode." });
  }

  studioLoginAttempts.delete(ip);
  const token = signStudioToken(portal);
  gistStudioSessions.set(token, { studioId: portal, createdAt: Date.now(), ip });
  const portalCookieName = `ll_studio_session_${portal}`;
  res.setHeader("Set-Cookie", `${portalCookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
  res.json({ success: true, token, portal });
});

app.post("/api/gist-studio/logout", (req, res) => {
  const cookies = parseCookies(req);
  const portal = resolveRequestedStudioPortal(req);
  const portalCookieName = `ll_studio_session_${portal}`;
  for (const t of [req.headers["x-studio-token"], cookies[portalCookieName], cookies.ll_studio_session]) {
    if (t) {
      gistStudioSessions.delete(t);
      revokedStudioTokens.add(t);
      if (revokedStudioTokens.size > 2000) {
        const first = revokedStudioTokens.values().next().value;
        revokedStudioTokens.delete(first);
      }
    }
  }
  res.setHeader("Set-Cookie", `${portalCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.json({ success: true });
});

app.get("/api/gist-studio/overview", requireGistStudioAuth, async (req, res) => {
  const profile = req.studioProfile;
  const fleet = await loadStudioFleet(profile);
  const readyCount = fleet.filter(a => Boolean(a.cookie)).length;
  res.json({
    totalAccounts: fleet.length,
    readyAccounts: readyCount,
    jobs: profile.jobs.slice(0, 15)
  });
});

async function fetchStudioGistJson(url, profile) {
  const fleet = await loadStudioFleet(profile);
  const sample = fleet.slice(0, 3);
  let lastRes = null;
  let lastData = {};
  let poolDirty = false;

  for (const acc of sample) {
    if (!acc?.cookie && acc?.password) {
      if (await reloginStudioAccount(acc)) poolDirty = true;
    }
    if (!acc?.cookie) continue;

    let r = await fetch(url, {
      headers: { "cookie": acc.cookie, "accept": "application/json", "user-agent": "Mozilla/5.0" }
    });
    let d = await r.json().catch(() => ({}));
    if (r.status === 401 && acc.password && await reloginStudioAccount(acc)) {
      poolDirty = true;
      r = await fetch(url, {
        headers: { "cookie": acc.cookie, "accept": "application/json", "user-agent": "Mozilla/5.0" }
      });
      d = await r.json().catch(() => ({}));
    }
    lastRes = r;
    lastData = d;
    if (r.ok) {
      if (poolDirty) await saveStudioFleet(fleet, profile);
      return { ok: true, status: r.status, data: d };
    }
    if (r.status !== 401) break;
  }

  if (poolDirty) await saveStudioFleet(fleet, profile);
  if (!lastRes) {
    const r = await fetch(url, { headers: { "accept": "application/json", "user-agent": "Mozilla/5.0" } });
    const d = await r.json().catch(() => ({}));
    return {
      ok: r.ok,
      status: r.status === 401 ? 502 : r.status,
      data: d
    };
  }
  // Never forward upstream 401 to the Studio client; 401 triggers Studio lock screen.
  const safeStatus = lastRes.status === 401 || lastRes.status === 403 ? 502 : lastRes.status;
  return { ok: false, status: safeStatus, data: lastData };
}

app.get("/api/gist-studio/trends", requireGistStudioAuth, async (req, res) => {
  try {
    const { ok, status, data: d } = await fetchStudioGistJson("https://lagoslife.app/api/gist?trends=1", req.studioProfile);
    if (!ok) return res.status(status).json({ error: d.error || "Failed to fetch trending tags." });
    res.json({ success: true, tags: Array.isArray(d.tags) ? d.tags : [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/gist-studio/inspect-post", requireGistStudioAuth, async (req, res) => {
  const postId = String(req.body?.postId || "").trim().replace(/[^a-f0-9]/gi, "");
  if (!postId) return res.status(400).json({ error: "Valid Post ID is required." });
  try {
    const { ok, status, data: d } = await fetchStudioGistJson(
      `https://lagoslife.app/api/gist?post=${encodeURIComponent(postId)}`,
      req.studioProfile
    );
    if (!ok || !d.post) {
      return res.status(status === 200 ? 404 : status).json({ error: d.error || "Post not found on Lagos Gist." });
    }
    if (isLockedStudioText(d.post.username)) {
      return res.status(403).json({ error: "Access locked for @shawtypearl." });
    }
    const normalizedPost = { ...d.post, text: d.post.text ?? d.post.body ?? "" };
    res.json({ success: true, post: normalizedPost });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/gist-studio/inspect-user", requireGistStudioAuth, async (req, res) => {
  const target = String(req.body?.target || "").trim();
  if (!target) return res.status(400).json({ error: "Username or user ID is required." });
  if (isLockedStudioText(target)) {
    return res.status(403).json({ error: "Access locked for @shawtypearl." });
  }
  try {
    const fleet = await loadStudioFleet(req.studioProfile);
    const seedCookies = fleet.slice(0, 5).map(a => a.cookie).filter(Boolean);
    const resolved = await resolveTargetIdAsync(target, seedCookies[0] || "");
    if (!resolved || !resolved.id) {
      return res.status(404).json({ error: `Could not find player "${target}".` });
    }
    if (isLockedStudioText(resolved.username)) {
      return res.status(403).json({ error: "Access locked for @shawtypearl." });
    }
    const limit = Math.min(200, Math.max(20, Number(req.body?.limit) || 100));
    const rawPosts = await fetchAllGistPostsForUser(resolved.id, seedCookies, limit);
    const posts = (Array.isArray(rawPosts) ? rawPosts : []).map(p => ({
      ...p,
      text: p.text ?? p.body ?? ""
    }));
    res.json({
      success: true,
      userId: resolved.id,
      username: resolved.username || target.replace(/^@/, ""),
      posts
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/gist-studio/post-raid", requireGistStudioAuth, async (req, res) => {
  const postId = String(req.body?.postId || "").trim().replace(/[^a-f0-9]/gi, "");
  const doLike = Boolean(req.body?.doLike);
  const doRegist = Boolean(req.body?.doRegist);
  const doComment = Boolean(req.body?.doComment);
  const rawComments = Array.isArray(req.body?.comments) ? req.body.comments.map(s => String(s).trim()).filter(Boolean) : [];
  if (!postId) return res.status(400).json({ error: "Post ID is required." });
  if (!doLike && !doRegist && !doComment) return res.status(400).json({ error: "Select at least one action." });
  if (doComment && rawComments.length === 0) return res.status(400).json({ error: "Comment lines required when commenting is enabled." });

  const fleet = await loadStudioFleet(req.studioProfile);
  try {
    const chk = await fetch(`https://lagoslife.app/api/gist?post=${encodeURIComponent(postId)}`, {
      headers: { "cookie": fleet[0]?.cookie || "", "accept": "application/json", "user-agent": "Mozilla/5.0" }
    }).then(r => r.json()).catch(() => ({}));
    if (isLockedStudioText(chk?.post?.username)) {
      return res.status(403).json({ error: "Access locked for @shawtypearl." });
    }
  } catch { }
  const actors = pickStudioSlice(fleet, req.body?.accountCount);
  if (!actors.length) return res.status(400).json({ error: "No active fleet accounts available." });

  const commentLimit = doComment ? Math.min(actors.length, Math.max(1, Number(req.body?.commentCount) || 25)) : 0;
  const totalSteps = (doLike ? actors.length : 0) + (doRegist ? actors.length : 0) + commentLimit;
  const { job, worker } = createStudioJob(
    `Post Raid (${postId.slice(0, 8)}...)`,
    totalSteps,
    `[INFO] Launching raid on post ${postId} with ${actors.length} accounts.`,
    req.studioProfile
  );

  (async () => {
    let poolDirty = false;
    try {
      if (doLike && !worker.cancelRequested) {
        logStudioJob(job, `[INFO] Dispatching ${actors.length} likes...`);
        await runStudioBatched(actors, 25, worker, async acc => {
          const prev = acc.cookie;
          const r = await executeStudioGistAction(acc, { action: "like", id: postId, on: true });
          if (acc.cookie !== prev) poolDirty = true;
          if (r.ok) job.stats.likes += 1;
          else job.stats.failed += 1;
          job.completedSteps += 1;
        });
        logStudioJob(job, `[OK] Likes phase done (${job.stats.likes} succeeded).`);
      }

      if (doRegist && !worker.cancelRequested) {
        logStudioJob(job, `[INFO] Dispatching ${actors.length} regists...`);
        await runStudioBatched(actors, 25, worker, async acc => {
          const prev = acc.cookie;
          const r = await executeStudioGistAction(acc, { action: "regist", id: postId, on: true });
          if (acc.cookie !== prev) poolDirty = true;
          if (r.ok) job.stats.regists += 1;
          else job.stats.failed += 1;
          job.completedSteps += 1;
        });
        logStudioJob(job, `[OK] Regists phase done (${job.stats.regists} succeeded).`);
      }

      if (doComment && commentLimit > 0 && !worker.cancelRequested) {
        const commenters = actors.slice(0, commentLimit);
        logStudioJob(job, `[INFO] Posting ${commenters.length} comments...`);
        await runStudioBatched(commenters, 15, worker, async (acc, idx) => {
          const text = rawComments[idx % rawComments.length];
          const prev = acc.cookie;
          const r = await executeStudioGistAction(acc, { action: "comment", id: postId, text });
          if (acc.cookie !== prev) poolDirty = true;
          if (r.ok) job.stats.comments += 1;
          else job.stats.failed += 1;
          job.completedSteps += 1;
        });
        logStudioJob(job, `[OK] Comments phase done (${job.stats.comments} posted).`);
      }

      if (poolDirty) await saveStudioFleet(fleet, req.studioProfile);
    } catch (err) {
      logStudioJob(job, `[ERR] Raid error: ${err.message}`);
    } finally {
      finishStudioJob(job, worker);
    }
  })();

  res.json({ success: true, jobId: job.id });
});

app.post("/api/gist-studio/mass-post", requireGistStudioAuth, async (req, res) => {
  const rawText = String(req.body?.rawText || "").trim();
  let hashtag = String(req.body?.hashtag || "").trim().replace(/^[#@]+/, "");
  if (hashtag) hashtag = "#" + hashtag;
  const mode = String(req.body?.mode || "cycle");
  const autoBoostLikes = Boolean(req.body?.autoBoostLikes);
  if (!rawText) return res.status(400).json({ error: "Post content is required." });
  if (isLockedStudioText(rawText) || isLockedStudioText(hashtag)) {
    return res.status(403).json({ error: "Access locked for @shawtypearl." });
  }

  const lines = rawText.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) return res.status(400).json({ error: "Provide at least one non-empty post line." });

  const fleet = await loadStudioFleet(req.studioProfile);
  const actors = pickStudioSlice(fleet, req.body?.accountCount);
  if (!actors.length) return res.status(400).json({ error: "No active fleet accounts available." });

  const boostTargetLikes = autoBoostLikes ? Math.min(actors.length * 3, fleet.length) : 0;
  const { job, worker } = createStudioJob(
    `Mass Post${hashtag ? " " + hashtag : ""} (${actors.length} accounts)`,
    actors.length + boostTargetLikes,
    `[INFO] Publishing ${actors.length} posts (mode: ${mode}${hashtag ? ", tag: " + hashtag : ""}).`,
    req.studioProfile
  );

  (async () => {
    let poolDirty = false;
    let loggedFirstErr = false;
    const createdPostIds = [];
    try {
      await runStudioBatched(actors, 8, worker, async (acc, idx) => {
        let text =
          mode === "exact" || mode === "single"
            ? lines[0]
            : mode === "random"
              ? lines[Math.floor(Math.random() * lines.length)]
              : lines[idx % lines.length];
        if (hashtag && !text.toLowerCase().includes(hashtag.toLowerCase())) {
          text = `${text} ${hashtag}`.trim();
        }
        const prev = acc.cookie;
        const r = await executeStudioGistAction(acc, { action: "post", text: text.slice(0, 280), chip: null });
        if (acc.cookie !== prev) poolDirty = true;
        if (r.ok) {
          job.stats.posts += 1;
          const pid = r.data?.post?.id || r.data?.id;
          if (pid) createdPostIds.push(pid);
        } else {
          job.stats.failed += 1;
          if (!loggedFirstErr && r?.data?.error) {
            loggedFirstErr = true;
            logStudioJob(job, `[WARN] LagosLife rejected post (${r.status}): ${r.data.error}`);
          }
        }
        job.completedSteps += 1;
      }, 450);

      logStudioJob(job, `[OK] Published ${job.stats.posts} posts (${createdPostIds.length} IDs captured).`);

      if (autoBoostLikes && createdPostIds.length > 0 && !worker.cancelRequested) {
        logStudioJob(job, `[INFO] Auto-boosting new posts with starter likes...`);
        const likeTasks = [];
        const readyPool = fleet.filter(a => Boolean(a.cookie));
        createdPostIds.forEach((pid, pIdx) => {
          for (let k = 1; k <= 3; k++) {
            const liker = readyPool[(pIdx * 3 + k) % readyPool.length];
            likeTasks.push({ acc: liker, pid });
          }
        });
        job.totalSteps = job.completedSteps + likeTasks.length;
        await runStudioBatched(likeTasks, 25, worker, async ({ acc, pid }) => {
          const r = await executeStudioGistAction(acc, { action: "like", id: pid, on: true });
          if (r.ok) job.stats.likes += 1;
          else job.stats.failed += 1;
          job.completedSteps += 1;
        });
        logStudioJob(job, `[OK] Auto-boost applied ${job.stats.likes} likes.`);
      }

      if (poolDirty) await saveStudioFleet(fleet, req.studioProfile);
    } catch (err) {
      logStudioJob(job, `[ERR] Mass post error: ${err.message}`);
    } finally {
      finishStudioJob(job, worker);
    }
  })();

  res.json({ success: true, jobId: job.id });
});

app.post("/api/gist-studio/profile-boost", requireGistStudioAuth, async (req, res) => {
  const target = String(req.body?.target || "").trim();
  const doFollow = Boolean(req.body?.doFollow);
  const doLike = Boolean(req.body?.doLike);
  const doRegist = Boolean(req.body?.doRegist);
  const postLimit = Math.min(20, Math.max(1, Number(req.body?.postLimit) || 5));

  if (!target) return res.status(400).json({ error: "Target @username is required." });
  if (isLockedStudioText(target)) {
    return res.status(403).json({ error: "Access locked for @shawtypearl." });
  }
  if (!doFollow && !doLike && !doRegist) return res.status(400).json({ error: "Select at least one action." });

  const fleet = await loadStudioFleet(req.studioProfile);
  const actors = pickStudioSlice(fleet, req.body?.accountCount);
  if (!actors.length) return res.status(400).json({ error: "No active fleet accounts available." });

  try {
    const seedCookies = fleet.slice(0, 5).map(a => a.cookie).filter(Boolean);
    const resolved = await resolveTargetIdAsync(target, seedCookies[0] || "");
    if (!resolved || !resolved.id) {
      return res.status(404).json({ error: `Could not resolve profile "${target}".` });
    }

    let targetPosts = [];
    if (doLike || doRegist) {
      const fetched = await fetchAllGistPostsForUser(resolved.id, seedCookies, postLimit);
      targetPosts = (Array.isArray(fetched) ? fetched : []).slice(0, postLimit);
    }

    const totalSteps =
      (doFollow ? actors.length : 0) +
      (doLike ? actors.length * targetPosts.length : 0) +
      (doRegist ? actors.length * targetPosts.length : 0);

    if (totalSteps === 0) {
      return res.status(400).json({ error: "Target has no posts to engage and Follow is unchecked." });
    }

    const label = resolved.username ? `@${resolved.username}` : target;
    const { job, worker } = createStudioJob(
      `Profile Boost (${label})`,
      totalSteps,
      `[INFO] Boosting ${label} with ${actors.length} accounts (${targetPosts.length} posts queued).`,
      req.studioProfile
    );

    (async () => {
      let poolDirty = false;
      try {
        if (doFollow && !worker.cancelRequested) {
          logStudioJob(job, `[INFO] Sending ${actors.length} follows to ${label}...`);
          await runStudioBatched(actors, 25, worker, async acc => {
            const prev = acc.cookie;
            const r = await executeStudioGistAction(acc, { action: "follow", id: resolved.id, on: true });
            if (acc.cookie !== prev) poolDirty = true;
            if (r.ok) job.stats.follows += 1;
            else job.stats.failed += 1;
            job.completedSteps += 1;
          });
          logStudioJob(job, `[OK] Follows completed (${job.stats.follows}).`);
        }

        for (const p of targetPosts) {
          if (worker.cancelRequested) break;
          if (doLike && !worker.cancelRequested) {
            await runStudioBatched(actors, 25, worker, async acc => {
              const prev = acc.cookie;
              const r = await executeStudioGistAction(acc, { action: "like", id: p.id, on: true });
              if (acc.cookie !== prev) poolDirty = true;
              if (r.ok) job.stats.likes += 1;
              else job.stats.failed += 1;
              job.completedSteps += 1;
            });
          }
          if (doRegist && !worker.cancelRequested) {
            await runStudioBatched(actors, 25, worker, async acc => {
              const prev = acc.cookie;
              const r = await executeStudioGistAction(acc, { action: "regist", id: p.id, on: true });
              if (acc.cookie !== prev) poolDirty = true;
              if (r.ok) job.stats.regists += 1;
              else job.stats.failed += 1;
              job.completedSteps += 1;
            });
          }
          logStudioJob(job, `[OK] Finished engagement on post ${p.id.slice(0, 8)}...`);
        }

        if (poolDirty) await saveStudioFleet(fleet, req.studioProfile);
      } catch (err) {
        logStudioJob(job, `[ERR] Profile boost error: ${err.message}`);
      } finally {
        finishStudioJob(job, worker);
      }
    })();

    res.json({ success: true, jobId: job.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/gist-studio/verify-fleet", requireGistStudioAuth, async (req, res) => {
  const fleet = await loadStudioFleet(req.studioProfile);
  if (!fleet.length) return res.status(400).json({ error: "Client fleet file is empty." });

  const { job, worker } = createStudioJob(
    `Fleet Health Check (${fleet.length} accounts)`,
    fleet.length,
    `[INFO] Verifying ${fleet.length} account sessions and auto-refreshing expired tokens...`,
    req.studioProfile
  );

  (async () => {
    let dirty = false;
    let alive = 0;
    try {
      await runStudioBatched(fleet, 30, worker, async acc => {
        try {
          let ok = false;
          if (acc.cookie) {
            const meRes = await fetch("https://lagoslife.app/api/auth/me", {
              headers: { "cookie": acc.cookie, "user-agent": "Mozilla/5.0" }
            });
            if (meRes.ok) ok = true;
          }
          if (!ok) {
            const fresh = await reloginStudioAccount(acc);
            if (fresh) {
              dirty = true;
              ok = true;
              job.stats.refreshed += 1;
            }
          }
          if (ok) alive += 1;
          else job.stats.failed += 1;
        } catch {
          job.stats.failed += 1;
        } finally {
          job.completedSteps += 1;
        }
      });
      if (dirty) await saveStudioFleet(fleet, req.studioProfile);
      logStudioJob(job, `[OK] Verified: ${alive}/${fleet.length} ready (${job.stats.refreshed} refreshed).`);
    } catch (err) {
      logStudioJob(job, `[ERR] Fleet verify error: ${err.message}`);
    } finally {
      finishStudioJob(job, worker);
    }
  })();

  res.json({ success: true, jobId: job.id });
});

app.post("/api/gist-studio/stop-job", requireGistStudioAuth, (req, res) => {
  const jobId = String(req.body?.jobId || "").trim();
  const worker = activeStudioWorkers.get(jobId);
  if (worker) {
    worker.cancelRequested = true;
  }
  const job = req.studioProfile.jobs.find(j => j.id === jobId);
  if (job && job.status === "RUNNING") {
    job.status = "CANCELLED";
    logStudioJob(job, "[STOPPED] Stop signal received.");
  }
  res.json({ success: true });
});

// Public Config (Announcement + Community Link)
app.get("/api/public/config", async (req, res) => {
  try {
    const cfg = await getSiteSettings();
    res.json(cfg);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public Receipt JSON
app.get("/api/receipt/:id", async (req, res) => {
  try {
    const r = await getReceiptById(req.params.id);
    if (!r) return res.status(404).json({ error: "Receipt not found" });
    res.json({ receipt: r });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public Shareable Receipt Page
app.get("/receipt/:id", async (req, res) => {
  try {
    const r = await getReceiptById(req.params.id);
    const cfg = await getSiteSettings();
    if (!r) {
      return res.status(404).send(`<!doctype html><html><body style="font-family:sans-serif;padding:40px;text-align:center;"><h2>Receipt Not Found</h2><p>This MoneySender receipt ID does not exist.</p><a href="/">Back to MoneySender</a></body></html>`);
    }
    const fmt = (n) => `₦${Number(n || 0).toLocaleString()}`;
    const isDone = r.status === "COMPLETED" || (Number(r.total_amount) > 0 && Number(r.delivered_amount) >= Number(r.total_amount));
    const badgeColor = isDone ? "#059669" : r.status === "PAUSED" ? "#d97706" : "#2563eb";
    const statusText = isDone ? "COMPLETED ✅" : r.status;
    const when = r.finished_at ? new Date(Number(r.finished_at)).toLocaleString() : new Date(Number(r.started_at || Date.now())).toLocaleString();

    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>MoneySender Receipt ${r.receipt_id}</title>
</head>
<body style="margin:0;background:#f5f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;padding:24px 16px;">
  <div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid rgba(15,23,42,.08);border-radius:20px;padding:24px;box-shadow:0 12px 30px rgba(15,23,42,.06);">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
      <strong style="font-size:16px;">MoneySender Receipt</strong>
      <span style="background:${badgeColor}1a;color:${badgeColor};padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;">${statusText}</span>
    </div>
    <div style="font-size:28px;font-weight:800;font-family:monospace;margin:8px 0;">${fmt(r.delivered_amount)}</div>
    <div style="font-size:12px;color:#64748b;margin-bottom:18px;">of ${fmt(r.total_amount)} · ${r.tx_count}/${r.total_txs} chunks settled</div>
    <div style="border-top:1px solid #e2e8f0;padding-top:14px;display:grid;gap:10px;font-size:13px;">
      <div style="display:flex;justify-content:space-between;"><span style="color:#64748b;">Receipt ID</span><strong style="font-family:monospace;">${r.receipt_id}</strong></div>
      <div style="display:flex;justify-content:space-between;"><span style="color:#64748b;">From</span><strong>@${r.sender_user}</strong></div>
      <div style="display:flex;justify-content:space-between;"><span style="color:#64748b;">To</span><strong>${r.target_label || r.target_user}</strong></div>
      <div style="display:flex;justify-content:space-between;"><span style="color:#64748b;">Sender Verification</span><strong>${r.verified_debit ? "Confirmed Sent ✅" : "Recorded on Server ✅"}</strong></div>
      <div style="display:flex;justify-content:space-between;"><span style="color:#64748b;">Timestamp</span><span>${when}</span></div>
    </div>
    <div style="margin-top:16px;padding:12px;border-radius:12px;background:#fffbeb;border:1px solid #fde68a;font-size:12px;color:#92400e;">
      <strong>Recipient Note:</strong> Open or refresh <strong>lagoslife.app</strong> to claim &amp; sync these incoming transfers into your LagosLife wallet.
    </div>
    <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap;">
      <a href="${cfg.communityUrl}" target="_blank" rel="noopener" style="flex:1;text-align:center;text-decoration:none;background:#16a34a;color:#fff;padding:10px 14px;border-radius:10px;font-size:13px;font-weight:700;">💬 Join WhatsApp Community</a>
      <a href="/" style="flex:1;text-align:center;text-decoration:none;background:#0f172a;color:#fff;padding:10px 14px;border-radius:10px;font-size:13px;font-weight:700;">Open MoneySender</a>
    </div>
  </div>
</body>
</html>`);
  } catch (err) {
    res.status(500).send("Error loading receipt");
  }
});

// Owner Daily Stats & Announcement Admin Routes
app.get("/owner", (req, res) => {
  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>MoneySender — Private Owner Console</title>
  <style>
    body{margin:0;background:#0b0f17;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px 16px;}
    .wrap{max-width:680px;margin:0 auto;}
    .card{background:#121826;border:1px solid rgba(255,255,255,.09);border-radius:18px;padding:20px;margin-bottom:16px;}
    input,button{font-family:inherit;border-radius:10px;border:1px solid rgba(255,255,255,.12);padding:10px 12px;font-size:14px;}
    input{background:#0b0f17;color:#f8fafc;width:100%;box-sizing:border-box;}
    button{cursor:pointer;font-weight:700;}
    .btn-gold{background:#f59e0b;color:#0b0f17;border:none;}
    .btn-green{background:#10b981;color:#0b0f17;border:none;}
    .btn-red{background:#ef4444;color:#fff;border:none;}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0;}
    .stat{background:#0b0f17;border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:12px;}
    .muted{color:#94a3b8;font-size:12px;}
    .hidden{display:none;}
    a{color:#fbbf24;}
  </style>
</head>
<body>
  <div class="wrap">
    <h2 style="margin:0 0 14px;">🛡️ MoneySender Owner Console</h2>
    <div id="lock-card" class="card">
      <p class="muted" style="margin-top:0;">Enter your Admin PIN to access live controls &amp; daily analytics.</p>
      <div style="display:flex;gap:8px;">
        <input id="pin-input" type="password" placeholder="Admin PIN">
        <button id="btn-unlock" class="btn-gold">Unlock</button>
      </div>
      <p id="pin-err" class="muted" style="color:#f87171;"></p>
    </div>

    <div id="dash" class="hidden">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <strong id="site-state-label">Site Status</strong>
            <div class="muted" id="db-mode-label"></div>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="btn-play" class="btn-green">▶ Play (Go Live)</button>
            <button id="btn-pause" class="btn-red">⏸ Pause Site</button>
          </div>
        </div>
      </div>

      <div class="card">
        <strong>📊 Today &amp; 7-Day Volume</strong>
        <div class="grid" id="summary-grid"></div>
        <div id="daily-list" class="muted"></div>
      </div>

      <div class="card">
        <strong>📢 Public Announcement &amp; Community Link</strong>
        <div style="display:grid;gap:10px;margin-top:10px;">
          <input id="ann-input" placeholder="Announcement banner text">
          <input id="comm-input" placeholder="WhatsApp / Community URL">
          <button id="btn-save-ann" class="btn-gold">Save Banner &amp; Link</button>
        </div>
      </div>

      <div class="card">
        <strong>🧾 Recent Receipts</strong>
        <div id="recent-list" class="muted" style="margin-top:10px;display:grid;gap:6px;"></div>
      </div>
    </div>
  </div>
  <script>
    const $ = id => document.getElementById(id);
    const fmt = n => '₦' + Number(n || 0).toLocaleString();
    let adminPin = sessionStorage.getItem('ms_owner_pin') || '';

    async function loadDash() {
      const res = await fetch('/api/admin/daily-stats', { headers: { 'x-admin-pin': adminPin } });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { $('pin-err').textContent = d.error || 'Invalid PIN'; return false; }
      sessionStorage.setItem('ms_owner_pin', adminPin);
      $('lock-card').classList.add('hidden');
      $('dash').classList.remove('hidden');

      $('site-state-label').textContent = d.paused ? '⏸ Site is PAUSED (Maintenance)' : '🟢 Site is LIVE';
      $('db-mode-label').textContent = 'Database: ' + d.dbMode;

      const t = d.today || {}, a = d.allTime || {};
      $('summary-grid').innerHTML =
        '<div class="stat"><div class="muted">Today Transfers</div><strong style="font-size:20px;">' + (t.transfers||0) + '</strong><div class="muted">' + (t.unique_senders||0) + ' senders · ' + (t.chunks||0) + ' TXs</div></div>' +
        '<div class="stat"><div class="muted">Today Volume</div><strong style="font-size:20px;color:#34d399;">' + fmt(t.volume) + '</strong><div class="muted">All-time: ' + fmt(a.volume) + '</div></div>';

      $('daily-list').innerHTML = (d.daily || []).map(r =>
        '<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.05);"><span>' + r.day + '</span><span>' + r.transfers + ' jobs · ' + fmt(r.volume) + '</span></div>'
      ).join('') || 'No transfers yet.';

      $('recent-list').innerHTML = (d.recent || []).map(r =>
        '<div style="display:flex;justify-content:space-between;gap:8px;"><span>@' + r.sender_user + ' → ' + (r.target_label||'') + ' (' + fmt(r.delivered_amount) + ')</span><a href="/receipt/' + r.receipt_id + '" target="_blank">' + r.receipt_id + '</a></div>'
      ).join('') || 'No receipts yet.';

      if (d.settings) {
        $('ann-input').value = d.settings.announcement || '';
        $('comm-input').value = d.settings.communityUrl || '';
      }
      return true;
    }

    $('btn-unlock').onclick = () => { adminPin = $('pin-input').value.trim(); loadDash(); };
    $('btn-play').onclick = async () => {
      await fetch('/api/admin/maintenance', { method:'POST', headers:{'content-type':'application/json','x-admin-pin':adminPin}, body: JSON.stringify({ paused: false }) });
      loadDash();
    };
    $('btn-pause').onclick = async () => {
      await fetch('/api/admin/maintenance', { method:'POST', headers:{'content-type':'application/json','x-admin-pin':adminPin}, body: JSON.stringify({ paused: true }) });
      loadDash();
    };
    $('btn-save-ann').onclick = async () => {
      await fetch('/api/admin/announcement', { method:'POST', headers:{'content-type':'application/json','x-admin-pin':adminPin}, body: JSON.stringify({ announcement: $('ann-input').value.trim(), communityUrl: $('comm-input').value.trim() }) });
      alert('Saved!');
    };
    if (adminPin) loadDash();
  </script>
</body>
</html>`);
});

app.get("/api/admin/daily-stats", async (req, res) => {
  const pin = req.headers["x-admin-pin"] || req.query.pin;
  if (pin !== ADMIN_PASSCODE) return res.status(401).json({ error: "Invalid Admin PIN" });
  try {
    const [stats, settings] = await Promise.all([getAdminDailyStats(), getSiteSettings()]);
    res.json({ ...stats, settings, paused: maintenanceMode });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/admin/export-audit", async (req, res) => {
  const pin = req.headers["x-admin-pin"] || req.query.pin;
  if (pin !== ADMIN_PASSCODE) return res.status(401).json({ error: "Invalid Admin PIN" });
  try {
    const sinceHours = Number(req.query.sinceHours || 0);
    const limit = Number(req.query.limit || 5000);
    const onlyAffected = req.query.onlyAffected === "1" || req.query.onlyAffected === "true";
    const filterUser = String(req.query.username || "").trim().toLowerCase().replace(/^@/, "");
    const format = String(req.query.format || "json").toLowerCase();

    const audit = await getFullAuditExport({ sinceHours, limit });
    let rows = onlyAffected ? audit.affectedAutoResumed : audit.transfers;
    if (filterUser) {
      rows = rows.filter((r) => r.senderUser === filterUser || String(r.targetUser || "").toLowerCase().includes(filterUser));
    }

    if (format === "csv") {
      const esc = (v) => {
        const s = v === null || v === undefined ? "" : String(v);
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const origin = `${req.protocol}://${req.get("host")}`;
      const header = [
        "receipt_id", "receipt_url", "job_id", "sender_user", "sender_name", "job_type",
        "target_label", "target_user", "total_amount", "delivered_amount", "remaining_amount",
        "tx_count", "total_txs", "status", "verified_debit", "auto_resumed_on_boot",
        "had_user_pause_log", "started_at_iso", "finished_at_iso", "updated_at_iso", "auto_resume_log"
      ];
      const lines = [header.join(",")];
      for (const r of rows) {
        lines.push([
          r.receiptId || "",
          r.receiptUrl ? `${origin}${r.receiptUrl}` : "",
          r.jobId || "",
          r.senderUser || "",
          r.senderName || "",
          r.jobType || "",
          r.targetLabel || "",
          r.targetUser || "",
          r.totalAmount ?? 0,
          r.deliveredAmount ?? 0,
          r.remainingAmount ?? 0,
          r.txCount ?? 0,
          r.totalTxs ?? 1,
          r.status || "",
          r.verifiedDebit ? "true" : "false",
          r.autoResumedOnBoot ? "TRUE" : "false",
          r.hadUserPauseLog ? "true" : "false",
          r.startedAt ? new Date(r.startedAt).toISOString() : "",
          r.finishedAt ? new Date(r.finishedAt).toISOString() : "",
          r.updatedAt ? new Date(r.updatedAt).toISOString() : "",
          r.autoResumeLog || ""
        ].map(esc).join(","));
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="moneysender-audit-${new Date().toISOString().slice(0, 10)}.csv"`);
      return res.send(lines.join("\r\n"));
    }

    if (req.query.download === "1") {
      res.setHeader("Content-Disposition", `attachment; filename="moneysender-audit-${new Date().toISOString().slice(0, 10)}.json"`);
    }
    return res.json({
      ...audit,
      filteredTransfers: rows
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get("/admin/audit", (req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MoneySender Full Audit & Account Statements</title>
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; font-family: Inter, system-ui, -apple-system, sans-serif; background: #090d16; color: #e5e7eb; }
    .wrap { max-width: 1280px; margin: 0 auto; padding: 24px 16px 60px; }
    h1 { margin: 0 0 6px; font-size: 24px; color: #fff; }
    .sub { color: #9ca3af; font-size: 13px; margin-bottom: 18px; }
    .bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 12px; margin-bottom: 16px; }
    input, select, button { background: #0b1220; color: #f3f4f6; border: 1px solid #374151; border-radius: 8px; padding: 8px 12px; font-size: 13px; }
    button { cursor: pointer; font-weight: 600; background: #2563eb; border-color: #2563eb; }
    button.sec { background: #1f2937; border-color: #374151; }
    button.green { background: #059669; border-color: #059669; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .card { background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 14px; }
    .card.warn { border-color: #b45309; background: #1c1308; }
    .card .k { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #9ca3af; }
    .card .v { font-size: 22px; font-weight: 700; margin-top: 6px; color: #fff; }
    .tabs { display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
    .tab { background: #111827; border: 1px solid #374151; color: #d1d5db; padding: 8px 14px; border-radius: 8px; cursor: pointer; font-size: 13px; font-weight: 600; }
    .tab.active { background: #2563eb; border-color: #2563eb; color: #fff; }
    table { width: 100%; border-collapse: collapse; background: #111827; border-radius: 12px; overflow: hidden; font-size: 13px; }
    th, td { padding: 10px 12px; border-bottom: 1px solid #1f2937; text-align: left; vertical-align: top; }
    th { background: #0f172a; color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; position: sticky; top: 0; }
    tr:hover { background: #161f33; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; }
    .pill.red { background: rgba(239,68,68,.18); color: #fca5a5; border: 1px solid rgba(239,68,68,.4); }
    .pill.ok { background: rgba(16,185,129,.16); color: #6ee7b7; }
    .pill.warn { background: rgba(245,158,11,.16); color: #fcd34d; }
    .pill.gray { background: rgba(156,163,175,.16); color: #d1d5db; }
    a { color: #60a5fa; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .stmt { background: #111827; border: 1px solid #1f2937; border-radius: 12px; margin-bottom: 14px; overflow: hidden; }
    .stmt-hdr { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; padding: 12px 14px; background: #0f172a; border-bottom: 1px solid #1f2937; }
    .muted { color: #9ca3af; font-size: 12px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
  </style>
</head>
<body>
<div class="wrap">
  <h1>MoneySender Full Database Audit & Account Statements</h1>
  <div class="sub">Inspect all receipts, account statements, and transfers flagged as auto-resumed on server restart.</div>

  <div class="bar">
    <input id="pin" type="password" placeholder="Admin PIN" style="width:140px;" />
    <input id="search" type="text" placeholder="Filter by @username or receipt ID..." style="flex:1; min-width:200px;" />
    <select id="since">
      <option value="0">All Time</option>
      <option value="24">Last 24 Hours</option>
      <option value="48">Last 48 Hours</option>
      <option value="168">Last 7 Days</option>
    </select>
    <button onclick="loadAudit()">Load Audit</button>
    <button class="green" onclick="downloadFile('csv')">Export CSV</button>
    <button class="sec" onclick="downloadFile('json')">Export JSON</button>
  </div>

  <div id="status" class="sub">Enter your Admin PIN and click Load Audit.</div>
  <div id="cards" class="cards"></div>

  <div class="tabs">
    <button class="tab active" data-tab="affected" onclick="setTab('affected')">Flagged Auto-Resumed</button>
    <button class="tab" data-tab="statements" onclick="setTab('statements')">Account Statements (By User)</button>
    <button class="tab" data-tab="all" onclick="setTab('all')">All Transfers & Receipts</button>
  </div>

  <div id="content"></div>
</div>
<script>
let AUDIT = null;
let TAB = 'affected';
const fmtN = (n) => '₦' + Number(n || 0).toLocaleString();
const fmtT = (ts) => ts ? new Date(Number(ts)).toLocaleString() : '-';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

function setTab(t) {
  TAB = t;
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  render();
}

function getPin() {
  return document.getElementById('pin').value.trim();
}

async function loadAudit() {
  const pin = getPin();
  if (!pin) return alert('Enter Admin PIN');
  const since = document.getElementById('since').value;
  document.getElementById('status').textContent = 'Loading full database audit...';
  const res = await fetch('/api/admin/export-audit?sinceHours=' + encodeURIComponent(since), {
    headers: { 'x-admin-pin': pin }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    document.getElementById('status').textContent = data.error || 'Failed to load audit';
    return;
  }
  AUDIT = data;
  document.getElementById('status').textContent = 'Loaded (' + data.dbMode + ') at ' + new Date(data.generatedAt).toLocaleString();
  render();
}

function downloadFile(fmt) {
  const pin = getPin();
  if (!pin) return alert('Enter Admin PIN first');
  const since = document.getElementById('since').value;
  const user = document.getElementById('search').value.trim();
  const url = '/api/admin/export-audit?format=' + encodeURIComponent(fmt) + '&download=1&pin=' + encodeURIComponent(pin) + '&sinceHours=' + encodeURIComponent(since) + '&username=' + encodeURIComponent(user);
  window.open(url, '_blank');
}

function pillForStatus(s) {
  if (s === 'COMPLETED') return '<span class="pill ok">COMPLETED</span>';
  if (s === 'RUNNING') return '<span class="pill warn">RUNNING</span>';
  if (s === 'PAUSED' || s === 'WAITING_2FA') return '<span class="pill gray">' + esc(s) + '</span>';
  return '<span class="pill red">' + esc(s) + '</span>';
}

function renderTransfersTable(rows) {
  if (!rows.length) return '<div class="card">No matching transfers found.</div>';
  return '<table><thead><tr><th>When</th><th>Sender</th><th>Recipient</th><th>Delivered / Total</th><th>Chunks</th><th>Status</th><th>Auto-Resumed?</th><th>Receipt</th></tr></thead><tbody>' +
    rows.map(r => '<tr>' +
      '<td class="muted">' + esc(fmtT(r.startedAt || r.updatedAt)) + '</td>' +
      '<td><strong>@' + esc(r.senderUser) + '</strong>' + (r.senderName ? '<div class="muted">' + esc(r.senderName) + '</div>' : '') + '</td>' +
      '<td>' + esc(r.targetLabel || r.targetUser || '-') + '</td>' +
      '<td><strong>' + fmtN(r.deliveredAmount) + '</strong><div class="muted">of ' + fmtN(r.totalAmount) + '</div></td>' +
      '<td>' + esc(r.txCount) + ' / ' + esc(r.totalTxs) + '</td>' +
      '<td>' + pillForStatus(r.status) + '</td>' +
      '<td>' + (r.autoResumedOnBoot ? '<span class="pill red">AUTO-RESUMED ON BOOT</span><div class="muted">' + esc(r.autoResumeLog || '') + '</div>' : '<span class="muted">No</span>') + '</td>' +
      '<td class="mono">' + (r.receiptId ? '<a target="_blank" href="' + esc(r.receiptUrl) + '">' + esc(r.receiptId) + '</a>' : '-') + '</td>' +
    '</tr>').join('') + '</tbody></table>';
}

function render() {
  if (!AUDIT) return;
  const s = AUDIT.summary;
  document.getElementById('cards').innerHTML =
    '<div class="card warn"><div class="k">Affected Accounts (Auto-Resumed)</div><div class="v">' + s.affectedAccountsCount + '</div></div>' +
    '<div class="card warn"><div class="k">Flagged Auto-Resumed Transfers</div><div class="v">' + s.affectedTransfersCount + '</div></div>' +
    '<div class="card warn"><div class="k">Auto-Resumed Volume</div><div class="v">' + fmtN(s.affectedDeliveredVolume) + '</div></div>' +
    '<div class="card"><div class="k">Total Accounts</div><div class="v">' + s.totalAccounts + '</div></div>' +
    '<div class="card"><div class="k">Total Transfers</div><div class="v">' + s.totalTransfers + '</div></div>' +
    '<div class="card"><div class="k">Total Volume Delivered</div><div class="v">' + fmtN(s.totalDelivered) + '</div></div>';

  const q = document.getElementById('search').value.trim().toLowerCase().replace(/^@/, '');
  const matchTransfer = (t) => !q || String(t.senderUser).includes(q) || String(t.receiptId || '').toLowerCase().includes(q) || String(t.targetLabel || '').toLowerCase().includes(q);

  if (TAB === 'affected') {
    document.getElementById('content').innerHTML = renderTransfersTable(AUDIT.affectedAutoResumed.filter(matchTransfer));
  } else if (TAB === 'all') {
    document.getElementById('content').innerHTML = renderTransfersTable(AUDIT.transfers.filter(matchTransfer));
  } else {
    const stmts = AUDIT.accountStatements.filter(a => !q || a.username.includes(q) || a.transfers.some(matchTransfer));
    document.getElementById('content').innerHTML = stmts.length ? stmts.map(a =>
      '<div class="stmt">' +
        '<div class="stmt-hdr">' +
          '<div><strong>@' + esc(a.username) + '</strong>' + (a.senderName ? ' <span class="muted">(' + esc(a.senderName) + ')</span>' : '') +
            (a.autoResumedCount ? ' <span class="pill red">' + a.autoResumedCount + ' AUTO-RESUMED (' + fmtN(a.autoResumedDelivered) + ')</span>' : '') +
          '</div>' +
          '<div class="muted">' + a.totalTransfers + ' transfers • ' + a.totalChunks + ' chunks • Delivered: <strong>' + fmtN(a.totalDelivered) + '</strong></div>' +
        '</div>' +
        renderTransfersTable(a.transfers) +
      '</div>'
    ).join('') : '<div class="card">No matching accounts.</div>';
  }
}

document.getElementById('search').addEventListener('input', render);
const urlPin = new URLSearchParams(location.search).get('pin');
if (urlPin) { document.getElementById('pin').value = urlPin; loadAudit(); }
</script>
</body>
</html>`);
});

app.post("/api/admin/announcement", async (req, res) => {
  const pin = req.headers["x-admin-pin"] || req.body?.pin;
  if (pin !== ADMIN_PASSCODE) return res.status(401).json({ error: "Invalid Admin PIN" });
  try {
    const updated = await setSiteSettings({
      announcement: req.body?.announcement,
      communityUrl: req.body?.communityUrl
    });
    res.json({ success: true, settings: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/admin/maintenance", (req, res) => {
  const pin = req.headers["x-admin-pin"] || req.body?.pin;
  if (pin !== ADMIN_PASSCODE) return res.status(401).json({ error: "Invalid Admin PIN" });
  maintenanceMode = Boolean(req.body?.paused);
  res.json({ success: true, paused: maintenanceMode });
});

// Health check for Render & uptime monitors
app.get("/health", (req, res) => {
  res.json({ status: "ok", dbMode: getDbMode(), uptime: process.uptime() });
});

async function resumeInterruptedJobsOnBoot() {
  try {
    const items = await loadResumableJobs();
    if (!items.length) return;
    let resumedCount = 0;
    for (const { username, job } of items) {
      if (!job || !job.id || Number(job.remaining || 0) <= 0) continue;
      const saved = await loadLatestSessionByUser(username).catch(() => null);
      if (!saved || !saved.token || !saved.account) continue;

      let session = clientSessions.get(saved.token);
      if (!session) {
        session = { account: saved.account, jobs: [] };
        clientSessions.set(saved.token, session);
      }
      if (!session.jobs.some((j) => j.id === job.id)) {
        session.jobs.unshift(job);
      }
      if (job.status === "RUNNING") {
        job.status = "PAUSED";
        job.logs = job.logs || [];
        job.logs.push(`[${new Date().toLocaleTimeString()}] ⏸️ Server restarted — transfer safely paused with ₦${Number(job.remaining).toLocaleString()} remaining. Click Resume to continue.`);
        await upsertClientJob(username, job).catch(() => { });
        resumedCount++;
      }
    }
    if (resumedCount > 0) {
      console.log(`⏸️ Safely paused ${resumedCount} interrupted transfer job(s) from database after server restart.`);
    }
  } catch (err) {
    console.error("⚠️ Failed to resume interrupted jobs on boot:", err.message);
  }
}

// -------------------------------------------------------------
// Fleet 20 Equal-Split Vault (/fleet20)
// -------------------------------------------------------------
const FLEET20_USERS = [
  "milespete", "kuronox",
  "topetoluru", "topetoluru01", "tolusuprat", "tolarsupra", "ridayatun",
  "assfatbeau", "assfatbeau1", "tolusupra1", "tolusupra2", "tolusupra3",
  "tolusupra4", "tolusupra5", "tolusupra6", "tolusupra7", "tolusupra8",
  "supratolu1", "supratolu2", "supratolu3", "supratolu4", "supratolu5"
];

let fleet20ActiveJob = null;

async function loadFleet20Accounts() {
  const rows = await Promise.all(FLEET20_USERS.map(async (u) => {
    const sess = await loadLatestSessionByUser(u).catch(() => null);
    const acc = sess?.account || null;
    return { username: u, cookie: acc?.cookie || "", pin: acc?.pin || "4343", uid: acc?.uid || "" };
  }));
  return rows;
}

app.get("/fleet20", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  if (checkAdminAuth(req)) {
    return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "fleet20.html"));
  }
  return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "fleet20_login.html"));
});

app.get("/api/fleet20/balances", requireAdminAuth, async (req, res) => {
  const accts = await loadFleet20Accounts();
  let grandTotal = 0;
  const results = [];
  const batchSize = 4;
  for (let i = 0; i < accts.length; i += batchSize) {
    const batch = await Promise.all(accts.slice(i, i + batchSize).map(async (a) => {
      if (!a.cookie) return { username: a.username, ok: false, money: 0, error: "NO_SESSION" };
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await fetch("https://lagoslife.app/api/save", {
            headers: { cookie: a.cookie, accept: "application/json", "user-agent": "Mozilla/5.0" },
            signal: AbortSignal.timeout(20000)
          });
          if (!r.ok) {
            if ((r.status >= 500 || r.status === 429) && attempt < 2) {
              await sleep(1200 * (attempt + 1));
              continue;
            }
            return { username: a.username, ok: false, money: 0, error: `HTTP_${r.status}` };
          }
          const d = await r.json();
          const money = Number(d?.game?.money || 0);
          grandTotal += money;
          return { username: a.username, ok: true, money };
        } catch {
          if (attempt === 2) return { username: a.username, ok: false, money: 0, error: "TIMEOUT" };
          await sleep(1200);
        }
      }
    }));
    results.push(...batch);
  }
  res.json({ accounts: results, grandTotal });
});

app.get("/api/fleet20/resolve", requireAdminAuth, async (req, res) => {
  const q = String(req.query.q || "").trim().replace(/^@/, "");
  if (!q) return res.status(400).json({ error: "Username required" });
  const accts = await loadFleet20Accounts();
  const withCookie = accts.find((a) => a.cookie && String(a.username || "").toLowerCase() !== q.toLowerCase()) || accts.find((a) => a.cookie);
  if (!withCookie) return res.status(500).json({ error: "No fleet session available" });
  try {
    const r = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`, {
      headers: { cookie: withCookie.cookie, accept: "application/json", "user-agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(10000)
    });
    const d = await r.json();
    const list = d?.players || [];
    const exact = list.find((p) => String(p.username || "").toLowerCase() === q.toLowerCase()) || list[0];
    if (!exact) return res.status(404).json({ error: "Player not found" });
    res.json({ player: { id: exact.id, username: exact.username, name: exact.name || "" } });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/fleet20/status", requireAdminAuth, async (req, res) => {
  const logs = await getJsonSetting("fleet20_logs", []);
  res.json({ activeJob: fleet20ActiveJob, logs: Array.isArray(logs) ? logs : [] });
});

app.post("/api/fleet20/stop", requireAdminAuth, (req, res) => {
  if (fleet20ActiveJob && fleet20ActiveJob.status === "RUNNING") {
    fleet20ActiveJob.cancelled = true;
    fleet20ActiveJob.status = "STOPPED";
    fleet20ActiveJob.logs.push(`[${new Date().toLocaleTimeString()}] 🛑 Cancelled by user.`);
  }
  res.json({ ok: true });
});

app.post("/api/fleet20/send", requireAdminAuth, async (req, res) => {
  if (fleet20ActiveJob && fleet20ActiveJob.status === "RUNNING") {
    return res.status(409).json({ error: "A fleet send is already running. Stop it first." });
  }
  const toUid = String(req.body?.toUid || "").trim();
  const toUsername = String(req.body?.toUsername || "").trim();
  const totalAmount = Math.floor(Number(req.body?.totalAmount || 0));
  const pin = String(req.body?.pin || "4343").trim();
  if (!toUid || !totalAmount || totalAmount < 20) {
    return res.status(400).json({ error: "Valid recipient and totalAmount (>= 20) required" });
  }
  const selectedRaw = Array.isArray(req.body?.selectedAccounts) ? req.body.selectedAccounts : null;
  const selectedSet = selectedRaw ? new Set(selectedRaw.map((u) => String(u || "").trim().replace(/^@/, "").toLowerCase()).filter(Boolean)) : null;
  if (selectedSet && selectedSet.size === 0) {
    return res.status(400).json({ error: "Select at least 1 fleet account to send." });
  }
  const accts = (await loadFleet20Accounts()).filter((a) => {
    const uLow = String(a.username || "").toLowerCase();
    if (!a.cookie || uLow === toUsername.replace(/^@/, "").toLowerCase()) return false;
    if (selectedSet && !selectedSet.has(uLow)) return false;
    return true;
  });
  if (!accts.length) return res.status(400).json({ error: "No active selected fleet sessions found" });

  const per = Math.floor(totalAmount / accts.length);
  const rem = totalAmount % accts.length;
  const job = {
    id: "f20_" + Date.now(),
    toUid,
    toUsername,
    totalAmount,
    sentTotal: 0,
    accountsCount: accts.length,
    okAccounts: 0,
    status: "RUNNING",
    cancelled: false,
    logs: [`[${new Date().toLocaleTimeString()}] 🚀 Starting ₦${totalAmount.toLocaleString()} -> @${toUsername} across ${accts.length} accounts (₦${per.toLocaleString()} each)`]
  };
  fleet20ActiveJob = job;

  (async () => {
    const CHUNK_MAX = 1_000_000_000_000;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    await Promise.all(accts.map(async (a, idx) => {
      let remaining = per + (idx < rem ? 1 : 0);
      let sentByAcct = 0;
      let retries = 0;
      let guardOk = false;
      while (remaining > 0 && !job.cancelled) {
        const amt = Math.min(CHUNK_MAX, remaining);
        try {
          const sr = await fetch("https://lagoslife.app/api/send", {
            method: "POST",
            headers: {
              cookie: a.cookie,
              "content-type": "application/json",
              accept: "application/json",
              origin: "https://lagoslife.app",
              referer: "https://lagoslife.app/",
              "user-agent": "Mozilla/5.0"
            },
            body: JSON.stringify({ to: toUid, amount: amt, pin: pin || a.pin || "4343", ...(guardOk ? { guardOk: true } : {}) }),
            signal: AbortSignal.timeout(15000)
          });
          const txt = await sr.text();
          let data = null;
          try { data = JSON.parse(txt); } catch {}
          if (sr.ok && data?.ok !== false) {
            remaining -= amt;
            sentByAcct += amt;
            job.sentTotal += amt;
            retries = 0;
            guardOk = false;
            if (remaining > 0 && !job.cancelled) await sleep(31000);
            continue;
          }
          if (sr.status === 409 && data?.code === "money_guard_confirm" && !guardOk) {
            guardOk = true;
            continue;
          }
          if (sr.status === 429 && retries < 5) {
            retries++;
            const waitMs = Math.max(5000, Number(data?.retryAfterMs || 31000)) + 600;
            await sleep(waitMs);
            continue;
          }
          if (sr.status >= 500 && retries < 2) {
            retries++;
            await sleep(3000 * retries);
            continue;
          }
          job.logs.push(`[${a.username}] ❌ HTTP ${sr.status}: ${txt.slice(0, 100)}`);
          break;
        } catch (err) {
          if (retries < 2 && !job.cancelled) {
            retries++;
            await sleep(3000 * retries);
            continue;
          }
          job.logs.push(`[${a.username}] ❌ ${err.message}`);
          break;
        }
      }
      if (remaining === 0) {
        job.okAccounts += 1;
        job.logs.push(`[${a.username}] ✅ Sent ₦${sentByAcct.toLocaleString()}`);
      }
    }));

    if (!job.cancelled) {
      job.status = job.okAccounts === job.accountsCount ? "COMPLETED" : "PARTIAL";
    }
    job.logs.push(`[${new Date().toLocaleTimeString()}] 🏁 Finished (${job.status}): ₦${job.sentTotal.toLocaleString()} / ₦${job.totalAmount.toLocaleString()}`);

    const prevLogs = await getJsonSetting("fleet20_logs", []).catch(() => []);
    const nextLogs = [
      { at: Date.now(), status: job.status, toUsername, totalAmount, sentTotal: job.sentTotal, okAccounts: job.okAccounts, accountsCount: job.accountsCount },
      ...(Array.isArray(prevLogs) ? prevLogs : [])
    ].slice(0, 50);
    await setJsonSetting("fleet20_logs", nextLogs).catch(() => {});
  })();

  res.json({ ok: true, jobId: job.id });
});

// -------------------------------------------------------------
// Gist 20 Likes & Re-gists Only (/gist20)
// -------------------------------------------------------------
const GIST20_USERS = FLEET20_USERS.filter((u) => u !== "milespete" && u !== "kuronox");

app.get("/gist20", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  if (checkAdminAuth(req)) {
    return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "gist20.html"));
  }
  return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "fleet20_login.html"));
});

app.get("/api/gist20/feed", requireAdminAuth, async (req, res) => {
  const sess = await loadLatestSessionByUser(GIST20_USERS[0]).catch(() => null);
  const cookie = sess?.account?.cookie || "";
  try {
    const r = await fetch("https://lagoslife.app/api/gist?sort=new", {
      headers: { ...(cookie ? { cookie } : {}), accept: "application/json", "user-agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(10000)
    });
    const d = await r.json();
    res.json({ posts: (d?.posts || []).slice(0, 20) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/gist20/boost", requireAdminAuth, async (req, res) => {
  const postId = String(req.body?.postId || "").trim();
  const mode = String(req.body?.mode || "both");
  if (!postId) return res.status(400).json({ error: "postId required" });

  const doLike = mode === "both" || mode === "like";
  const doRegist = mode === "both" || mode === "regist";
  const sessions = await Promise.all(GIST20_USERS.map(async (u) => {
    const s = await loadLatestSessionByUser(u).catch(() => null);
    return { u, cookie: s?.account?.cookie || "" };
  }));

  let likesOk = 0;
  let registsOk = 0;
  const details = await Promise.all(sessions.map(async ({ u, cookie }) => {
    if (!cookie) return `${u}: NO_SESSION`;
    const parts = [];
    if (doLike) {
      const r = await fetch("https://lagoslife.app/api/gist", {
        method: "POST",
        headers: { cookie, "content-type": "application/json", accept: "application/json", origin: "https://lagoslife.app", referer: "https://lagoslife.app/", "user-agent": "Mozilla/5.0" },
        body: JSON.stringify({ action: "like", id: postId, on: true }),
        signal: AbortSignal.timeout(10000)
      }).catch(() => null);
      if (r && r.ok) { likesOk++; parts.push("like=OK"); } else { parts.push(`like=ERR(${r?.status || 0})`); }
    }
    if (doRegist) {
      const r = await fetch("https://lagoslife.app/api/gist", {
        method: "POST",
        headers: { cookie, "content-type": "application/json", accept: "application/json", origin: "https://lagoslife.app", referer: "https://lagoslife.app/", "user-agent": "Mozilla/5.0" },
        body: JSON.stringify({ action: "regist", id: postId, on: true }),
        signal: AbortSignal.timeout(10000)
      }).catch(() => null);
      if (r && r.ok) { registsOk++; parts.push("regist=OK"); } else { parts.push(`regist=ERR(${r?.status || 0})`); }
    }
    return `${u}: ${parts.join(", ")}`;
  }));

  res.json({ postId, total: sessions.length, likesOk, registsOk, details });
});

// -------------------------------------------------------------
// Lagos Gist 100+ Studio (/gist100, /mygist, /vipgist) — Mobile-First Light Theme
// -------------------------------------------------------------
const GIST100_PASSCODE = process.env.GIST100_PASSCODE || "3890";
const GIST_PERSONAL_PASSCODE = process.env.GIST_PERSONAL_PASSCODE || "2029";
const GIST_VIP1000_DEFAULT_PASSCODE = process.env.GIST_VIP1000_PASSCODE || "1000";
const GIST_EMMY_DEFAULT_PASSCODE = process.env.GIST_EMMY_PASSCODE || "emmy500";
const GIST100_LAGOS_GIST_ONLY = true;
const GIST100_CLIENT_CAP = 2000;
const GIST_VIP1000_CAP = 1000;
const GIST_EMMY_CAP = 500;
const gist100Sessions = new Map();
let gistSplitDone = false;

async function getClientGistPasscode() {
  const custom = await getJsonSetting("gist100_passcode", null).catch(() => null);
  return (typeof custom === "string" && custom.trim().length >= 4) ? custom.trim() : GIST100_PASSCODE;
}

async function getVip1000Passcode() {
  const custom = await getJsonSetting("gist_vip1000_passcode", null).catch(() => null);
  return (typeof custom === "string" && custom.trim().length >= 4) ? custom.trim() : GIST_VIP1000_DEFAULT_PASSCODE;
}

async function getEmmyPasscode() {
  const custom = await getJsonSetting("gist_emmy_passcode", null).catch(() => null);
  return (typeof custom === "string" && custom.trim().length >= 4) ? custom.trim() : GIST_EMMY_DEFAULT_PASSCODE;
}

function getGistSession(req) {
  const cookies = parseCookies(req);
  const token = req.headers["x-gist100-token"] || cookies.ll_gist100_session;
  if (!token) return null;
  return gist100Sessions.get(token) || null;
}

function checkGist100Auth(req) {
  return Boolean(getGistSession(req));
}

function requireGist100Auth(req, res, next) {
  const sess = getGistSession(req);
  if (sess) {
    req.gistScope = sess.scope || "client";
    return next();
  }
  return res.status(401).json({ error: "Unauthorized" });
}

app.post("/api/gist100/login", async (req, res) => {
  const passcode = String(req.body?.passcode || "").trim();
  let scope = null;
  if (passcode && passcode === (await getClientGistPasscode())) scope = "client";
  else if (passcode && passcode === GIST_PERSONAL_PASSCODE) scope = "personal";
  else if (passcode && passcode === (await getVip1000Passcode())) scope = "vip1000";
  else if (passcode && passcode === (await getEmmyPasscode())) scope = "emmy";
  if (!scope) {
    return res.status(401).json({ error: "Invalid Gist Studio passcode." });
  }
  const token = "g100_" + crypto.randomBytes(24).toString("hex");
  gist100Sessions.set(token, { scope, createdAt: Date.now() });
  res.setHeader("Set-Cookie", `ll_gist100_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
  res.json({ success: true, scope });
});

app.post("/api/gist100/set-passcode", requireGist100Auth, async (req, res) => {
  if (req.gistScope !== "vip1000" && req.gistScope !== "emmy") {
    return res.status(403).json({ error: "Custom password change is not enabled on this workspace." });
  }
  const nextCode = String(req.body?.newPasscode || "").trim();
  if (nextCode.length < 4 || nextCode.length > 64) {
    return res.status(400).json({ error: "Passcode must be 4 to 64 characters." });
  }
  if (nextCode === GIST100_PASSCODE || nextCode === GIST_PERSONAL_PASSCODE) {
    return res.status(400).json({ error: "Please choose a different passcode." });
  }
  const key = req.gistScope === "emmy" ? "gist_emmy_passcode" : "gist_vip1000_passcode";
  await setJsonSetting(key, nextCode);
  res.json({ ok: true, message: "Your custom password has been saved." });
});

function gistSettingKey(scope) {
  if (scope === "personal") return "gist_personal_accounts";
  if (scope === "vip1000") return "gist_vip1000_accounts";
  if (scope === "emmy") return "gist_emmy_accounts";
  return "gist100_accounts";
}

async function ensureGistPoolSplit() {
  if (gistSplitDone) return;
  gistSplitDone = true;
  try {
    const clientArr = await getJsonSetting("gist100_accounts", []);
    if (!Array.isArray(clientArr) || clientArr.length <= GIST100_CLIENT_CAP) return;
    const keep500 = clientArr.slice(0, GIST100_CLIENT_CAP);
    const overflow = clientArr.slice(GIST100_CLIENT_CAP);
    const personalArr = await getJsonSetting("gist_personal_accounts", []);
    const mergedMap = new Map((Array.isArray(personalArr) ? personalArr : []).map((a) => [String(a.username || "").toLowerCase(), a]));
    for (const acc of overflow) {
      const k = String(acc?.username || "").toLowerCase();
      if (k && !mergedMap.has(k)) mergedMap.set(k, acc);
    }
    const nextPersonal = [...mergedMap.values()];
    await setJsonSetting("gist100_accounts", keep500);
    await setJsonSetting("gist_personal_accounts", nextPersonal);
    console.log(`✂️ Split gist100_accounts: kept ${keep500.length} in client (3890), moved ${overflow.length} to personal (2029, total ${nextPersonal.length}).`);
  } catch (e) {
    gistSplitDone = false;
    console.error("⚠️ ensureGistPoolSplit error:", e.message);
  }
}

async function loadGist100Pool(scope = "client") {
  await ensureGistPoolSplit();
  const arr = await getJsonSetting(gistSettingKey(scope), []);
  return Array.isArray(arr) ? arr : [];
}

async function saveGist100Pool(arr, scope = "client") {
  let next = arr;
  if (scope === "client") next = arr.slice(0, GIST100_CLIENT_CAP);
  else if (scope === "vip1000") next = arr.slice(0, GIST_VIP1000_CAP);
  else if (scope === "emmy") next = arr.slice(0, GIST_EMMY_CAP);
  await setJsonSetting(gistSettingKey(scope), next);
}

async function loginGist100Account(username, password) {
  try {
    const r = await fetch("https://lagoslife.app/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", "user-agent": "Mozilla/5.0" },
      body: JSON.stringify({ username, password }),
      signal: AbortSignal.timeout(10000)
    });
    const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
    const d = await r.json().catch(() => ({}));
    if (r.ok && cookie) return { ok: true, cookie, uid: d?.user?.id || "" };
    return { ok: false, error: d?.error || `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function gist100FetchWithRelogin(acc, bodyObj, poolDirtyRef) {
  const call = (cookie) => fetch("https://lagoslife.app/api/gist", {
    method: "POST",
    headers: {
      cookie,
      "content-type": "application/json",
      accept: "application/json",
      origin: "https://lagoslife.app",
      referer: "https://lagoslife.app/",
      "user-agent": "Mozilla/5.0"
    },
    body: JSON.stringify(bodyObj),
    signal: AbortSignal.timeout(12000)
  });

  let r = acc.cookie ? await call(acc.cookie).catch(() => null) : null;
  if ((!r || r.status === 401) && acc.password) {
    const rel = await loginGist100Account(acc.username, acc.password);
    if (rel.ok) {
      acc.cookie = rel.cookie;
      if (rel.uid) acc.uid = rel.uid;
      acc.ok = true;
      poolDirtyRef.dirty = true;
      r = await call(acc.cookie).catch(() => null);
    } else {
      acc.ok = false;
      poolDirtyRef.dirty = true;
    }
  }
  return r;
}

function serveGistStudio(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  if (checkGist100Auth(req)) {
    return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "gist100.html"));
  }
  return res.sendFile(path.join(PRIVATE_ADMIN_DIR, "gist100_login.html"));
}
app.get("/gist100", serveGistStudio);
app.get("/mygist", serveGistStudio);
app.get("/vipgist", serveGistStudio);
app.get("/emmygist", serveGistStudio);

app.get("/api/gist100/accounts", requireGist100Auth, async (req, res) => {
  const pool = await loadGist100Pool(req.gistScope);
  const safe = pool.map((a) => ({ username: a.username, uid: a.uid || "", ok: Boolean(a.cookie && a.ok !== false) }));
  const cap = req.gistScope === "client" ? GIST100_CLIENT_CAP : req.gistScope === "vip1000" ? GIST_VIP1000_CAP : req.gistScope === "emmy" ? GIST_EMMY_CAP : null;
  res.json({ scope: req.gistScope, cap, lagosGistOnly: GIST100_LAGOS_GIST_ONLY, total: safe.length, ready: safe.filter((a) => a.ok).length, accounts: safe });
});

app.post("/api/gist100/accounts/add", requireGist100Auth, async (req, res) => {
  const scope = req.gistScope;
  const raw = String(req.body?.raw || "");
  const lines = raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return res.status(400).json({ error: "No accounts provided" });

  const pool = await loadGist100Pool(scope);
  const byUser = new Map(pool.map((a) => [String(a.username || "").toLowerCase(), a]));
  const cap = scope === "client" ? GIST100_CLIENT_CAP : scope === "vip1000" ? GIST_VIP1000_CAP : scope === "emmy" ? GIST_EMMY_CAP : Infinity;
  let added = 0;
  let updated = 0;
  const failed = [];

  const parsed = [];
  for (const line of lines) {
    const parts = line.split(/[\s|:]+/).filter(Boolean);
    if (parts.length < 2) { failed.push(`${line}: invalid format`); continue; }
    parsed.push({ username: parts[0].replace(/^@/, ""), password: parts[1] });
  }

  const batchSize = 10;
  for (let i = 0; i < parsed.length; i += batchSize) {
    const results = await Promise.all(parsed.slice(i, i + batchSize).map(async ({ username, password }) => {
      const login = await loginGist100Account(username, password);
      return { username, password, login };
    }));
    for (const { username, password, login } of results) {
      if (!login.ok) {
        failed.push(`${username}: ${login.error}`);
        continue;
      }
      const key = username.toLowerCase();
      const rec = { username, password, uid: login.uid, cookie: login.cookie, ok: true };
      if (byUser.has(key)) {
        Object.assign(byUser.get(key), rec);
        updated++;
      } else {
        if (pool.length >= cap) {
          failed.push(`${username}: slot limit (${cap}) reached`);
          continue;
        }
        pool.push(rec);
        byUser.set(key, rec);
        added++;
      }
    }
  }

  await saveGist100Pool(pool, scope);
  res.json({ added, updated, failed, total: pool.length, cap: Number.isFinite(cap) ? cap : null, scope });
});

app.post("/api/gist100/accounts/refresh", requireGist100Auth, async (req, res) => {
  const scope = req.gistScope;
  const pool = await loadGist100Pool(scope);
  const batchSize = 15;
  for (let i = 0; i < pool.length; i += batchSize) {
    await Promise.all(pool.slice(i, i + batchSize).map(async (a) => {
      if (!a.password) return;
      const login = await loginGist100Account(a.username, a.password);
      if (login.ok) {
        a.cookie = login.cookie;
        if (login.uid) a.uid = login.uid;
        a.ok = true;
      } else {
        a.ok = false;
      }
    }));
  }
  await saveGist100Pool(pool, scope);
  res.json({ total: pool.length, ready: pool.filter((a) => a.ok).length, scope });
});

app.get("/api/gist100/feed", requireGist100Auth, async (req, res) => {
  const sort = String(req.query.sort || "new");
  const qUser = String(req.query.username || "").trim().replace(/^@/, "");
  const before = String(req.query.before || "").trim();
  const pool = await loadGist100Pool(req.gistScope);
  const active = pool.find((a) => a.cookie && a.ok !== false) || pool[0];
  const makeHeaders = (cookie) => ({ ...(cookie ? { cookie } : {}), accept: "application/json", "user-agent": "Mozilla/5.0" });

  const fetchAuthedJson = async (url) => {
    let cookie = active?.cookie || "";
    let r = await fetch(url, { headers: makeHeaders(cookie), signal: AbortSignal.timeout(10000) });
    if (r.status === 401 && active?.password) {
      const rel = await loginGist100Account(active.username, active.password);
      if (rel.ok) {
        active.cookie = rel.cookie;
        active.ok = true;
        saveGist100Pool(pool, req.gistScope).catch(() => {});
        r = await fetch(url, { headers: makeHeaders(rel.cookie), signal: AbortSignal.timeout(10000) });
      }
    }
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  };

  try {
    if (qUser) {
      const pRes = await fetchAuthedJson(`https://lagoslife.app/api/players?q=${encodeURIComponent(qUser)}`);
      const players = pRes.data?.players || [];
      const qLow = qUser.toLowerCase();
      const match =
        players.find((p) => String(p.username || "").toLowerCase() === qLow) ||
        players.find((p) => String(p.username || "").toLowerCase().startsWith(qLow)) ||
        players[0];
      if (!match) return res.status(404).json({ error: `Player @${qUser} not found` });

      const userUrl = `https://lagoslife.app/api/gist?feed=user&of=${encodeURIComponent(match.id)}${before ? `&before=${encodeURIComponent(before)}` : ""}`;
      const gRes = await fetchAuthedJson(userUrl);
      const rawPosts = Array.isArray(gRes.data?.posts) ? gRes.data.posts : [];
      const gistPosts = rawPosts.map((p) => ({
        id: p.id,
        username: p.username || match.username,
        userId: p.userId || match.id,
        body: p.body || "",
        at: p.at || null,
        likes: p.likes || 0,
        regists: p.regists || 0,
        comments: p.comments || 0,
        platform: "gist"
      }));
      const nextBefore = rawPosts.length >= 25 ? (rawPosts[rawPosts.length - 1]?.at || null) : null;
      return res.json({
        player: { id: match.id, username: match.username, name: match.name || "" },
        posts: gistPosts,
        hasMore: Boolean(nextBefore),
        nextBefore
      });
    }

    if (sort === "vgram") {
      if (GIST100_LAGOS_GIST_ONLY) {
        return res.status(403).json({ error: "Only Lagos Gist is enabled for now." });
      }
      const vRes = await fetchAuthedJson("https://lagoslife.app/api/vgram?view=everyone");
      const posts = (vRes.data?.everyone || []).slice(0, 30).map((p) => ({
        id: p.id,
        username: p.username,
        body: p.caption || p.text || p.note || "(Vgram photo post)",
        likes: p.likes || 0,
        regists: p.comments || 0,
        platform: "vgram"
      }));
      return res.json({ posts });
    }

    const gSort = sort === "hot" ? "hot" : "new";
    const feedUrl = `https://lagoslife.app/api/gist?sort=${gSort}${before ? `&before=${encodeURIComponent(before)}` : ""}`;
    const fRes = await fetchAuthedJson(feedUrl);
    const rawPosts = Array.isArray(fRes.data?.posts) ? fRes.data.posts : [];
    const posts = rawPosts.slice(0, 30).map((p) => ({
      id: p.id,
      username: p.username,
      userId: p.userId,
      body: p.body || "",
      at: p.at || null,
      likes: p.likes || 0,
      regists: p.regists || 0,
      comments: p.comments || 0,
      platform: "gist"
    }));
    const nextBefore = gSort === "new" && rawPosts.length >= 25 ? (rawPosts[rawPosts.length - 1]?.at || null) : null;
    res.json({ posts, hasMore: Boolean(nextBefore), nextBefore });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const gist100ActiveJobs = { client: null, personal: null, vip1000: null, emmy: null };

app.get("/api/gist100/job", requireGist100Auth, (req, res) => {
  res.json({ job: gist100ActiveJobs[req.gistScope] });
});

app.post("/api/gist100/job/pause", requireGist100Auth, (req, res) => {
  const active = gist100ActiveJobs[req.gistScope];
  if (active && active.status === "RUNNING") {
    active.paused = true;
    active.status = "PAUSED";
  }
  res.json({ ok: true, job: active });
});

app.post("/api/gist100/job/resume", requireGist100Auth, (req, res) => {
  const active = gist100ActiveJobs[req.gistScope];
  if (active && active.status === "PAUSED") {
    active.paused = false;
    active.status = "RUNNING";
  }
  res.json({ ok: true, job: active });
});

app.post("/api/gist100/job/stop", requireGist100Auth, (req, res) => {
  const active = gist100ActiveJobs[req.gistScope];
  if (active && (active.status === "RUNNING" || active.status === "PAUSED")) {
    active.stopped = true;
    active.paused = false;
    active.status = "STOPPED";
  }
  res.json({ ok: true, job: active });
});

async function waitWhilePaused(job) {
  while (job.paused && !job.stopped) {
    await new Promise((r) => setTimeout(r, 400));
  }
}

app.post("/api/gist100/boost", requireGist100Auth, async (req, res) => {
  const scope = req.gistScope;
  const curJob = gist100ActiveJobs[scope];
  if (curJob && (curJob.status === "RUNNING" || curJob.status === "PAUSED")) {
    return res.status(409).json({ error: "A job is already running. Pause or Stop it first." });
  }
  const postId = String(req.body?.postId || "").trim();
  const mode = String(req.body?.mode || "both");
  const pool = await loadGist100Pool(scope);
  const ready = pool.filter((a) => a.cookie || a.password);
  const count = Math.min(ready.length, Math.max(1, Math.floor(Number(req.body?.count) || ready.length)));
  if (!postId) return res.status(400).json({ error: "postId required" });

  const chosen = ready.slice(0, count);
  const doLike = mode === "both" || mode === "like";
  const doRegist = mode === "both" || mode === "regist";
  const job = {
    id: "g100b_" + Date.now(),
    type: "boost",
    postId,
    mode,
    status: "RUNNING",
    phase: `Boosting 0/${chosen.length}`,
    paused: false,
    stopped: false,
    done: 0,
    total: chosen.length,
    likesOk: 0,
    registsOk: 0,
    posted: 0,
    errors: [],
    sampleIds: [],
    logs: [`[${new Date().toLocaleTimeString()}] Starting boost on ${postId} (${chosen.length} accounts)`]
  };
  gist100ActiveJobs[scope] = job;

  (async () => {
    const pushLog = (msg) => {
      job.logs.push(`[${new Date().toLocaleTimeString()}] ${msg}`);
      if (job.logs.length > 40) job.logs.shift();
    };
    const poolDirtyRef = { dirty: false };
    const batchSize = 10;
    for (let i = 0; i < chosen.length; i += batchSize) {
      await waitWhilePaused(job);
      if (job.stopped) break;
      await Promise.all(chosen.slice(i, i + batchSize).map(async (acc) => {
        if (job.stopped) return;
        if (doLike) {
          const r = await gist100FetchWithRelogin(acc, { action: "like", id: postId, on: true }, poolDirtyRef);
          if (r && r.ok) job.likesOk++; else if (job.errors.length < 30) job.errors.push(`${acc.username}: like HTTP ${r?.status || 0}`);
        }
        if (doRegist && !job.stopped) {
          const r = await gist100FetchWithRelogin(acc, { action: "regist", id: postId, on: true }, poolDirtyRef);
          if (r && r.ok) job.registsOk++; else if (job.errors.length < 30) job.errors.push(`${acc.username}: regist HTTP ${r?.status || 0}`);
        }
        job.done++;
      }));
      job.phase = `Boosting ${job.done}/${job.total}`;
      pushLog(`Batch ${job.done}/${job.total} (❤️ ${job.likesOk} · 🔁 ${job.registsOk})`);
    }
    if (!job.stopped) {
      job.status = "COMPLETED";
      job.phase = `Completed (${job.done}/${job.total})`;
      pushLog(`Finished boost: ❤️ ${job.likesOk}, 🔁 ${job.registsOk}`);
    } else {
      job.phase = `Stopped (${job.done}/${job.total})`;
      pushLog(`Stopped by user at ${job.done}/${job.total}`);
    }
    if (poolDirtyRef.dirty) await saveGist100Pool(pool, scope).catch(() => {});
  })();

  res.json({ ok: true, job });
});

app.post("/api/gist100/trend", requireGist100Auth, async (req, res) => {
  const scope = req.gistScope;
  const curJob = gist100ActiveJobs[scope];
  if (curJob && (curJob.status === "RUNNING" || curJob.status === "PAUSED")) {
    return res.status(409).json({ error: "A job is already running. Pause or Stop it first." });
  }
  const lines = Array.isArray(req.body?.lines) ? req.body.lines.map((s) => String(s || "").trim()).filter(Boolean) : [];
  if (!lines.length) return res.status(400).json({ error: "At least one post line required" });
  const delayMs = Math.min(5000, Math.max(0, Number(req.body?.delayMs) || 0));
  const autoBoost = Boolean(req.body?.autoBoost);

  const pool = await loadGist100Pool(scope);
  const ready = pool.filter((a) => a.cookie || a.password);
  const count = Math.min(ready.length, Math.max(1, Math.floor(Number(req.body?.count) || 10)));
  const chosen = ready.slice(0, count);
  const job = {
    id: "g100t_" + Date.now(),
    type: "trend",
    postId: "",
    status: "RUNNING",
    phase: `Posting 0/${chosen.length}`,
    paused: false,
    stopped: false,
    done: 0,
    total: chosen.length,
    likesOk: 0,
    registsOk: 0,
    posted: 0,
    errors: [],
    sampleIds: [],
    logs: [`[${new Date().toLocaleTimeString()}] Starting trend (${chosen.length} accounts)`]
  };
  gist100ActiveJobs[scope] = job;

  (async () => {
    const pushLog = (msg) => {
      job.logs.push(`[${new Date().toLocaleTimeString()}] ${msg}`);
      if (job.logs.length > 40) job.logs.shift();
    };
    const poolDirtyRef = { dirty: false };
    const created = [];
    for (let i = 0; i < chosen.length; i++) {
      await waitWhilePaused(job);
      if (job.stopped) break;
      const acc = chosen[i];
      const text = lines[i % lines.length];
      job.phase = `Posting as @${acc.username} (${i + 1}/${chosen.length})`;
      const r = await gist100FetchWithRelogin(acc, { action: "post", text, body: text }, poolDirtyRef);
      if (r && r.ok) {
        const d = await r.json().catch(() => ({}));
        if (d?.post?.id) {
          created.push({ id: d.post.id, username: acc.username });
          job.posted++;
          if (job.sampleIds.length < 20) job.sampleIds.push({ id: d.post.id, username: acc.username });
          pushLog(`@${acc.username} posted (${d.post.id})`);
        }
      } else {
        pushLog(`@${acc.username} failed (HTTP ${r?.status || 0})`);
      }
      job.done++;
      if (delayMs > 0 && i < chosen.length - 1 && !job.stopped) {
        await new Promise((res2) => setTimeout(res2, delayMs));
      }
    }

    if (autoBoost && created.length && !job.stopped) {
      const boosters = ready.slice(0, Math.min(ready.length, 25));
      const boostTargets = created.slice(0, 10);
      for (let bIdx = 0; bIdx < boostTargets.length; bIdx++) {
        const p = boostTargets[bIdx];
        await waitWhilePaused(job);
        if (job.stopped) break;
        job.phase = `Auto-boosting post ${bIdx + 1}/${boostTargets.length} (@${p.username})`;
        await Promise.all(boosters.map(async (acc) => {
          if (job.stopped) return;
          const rl = await gist100FetchWithRelogin(acc, { action: "like", id: p.id, on: true }, poolDirtyRef);
          if (rl && rl.ok) job.likesOk++;
          const rr = await gist100FetchWithRelogin(acc, { action: "regist", id: p.id, on: true }, poolDirtyRef);
          if (rr && rr.ok) job.registsOk++;
        }));
        pushLog(`Boosted @${p.username}'s post (total ❤️ ${job.likesOk}, 🔁 ${job.registsOk})`);
      }
    }

    if (!job.stopped) {
      job.status = "COMPLETED";
      job.phase = `Completed (${job.posted}/${job.total} posted)`;
      pushLog(`Trend finished: ${job.posted} posts, ❤️ ${job.likesOk}, 🔁 ${job.registsOk}`);
    } else {
      job.phase = `Stopped (${job.done}/${job.total})`;
      pushLog(`Stopped by user at ${job.done}/${job.total}`);
    }
    if (poolDirtyRef.dirty) await saveGist100Pool(pool, scope).catch(() => {});
  })();

  res.json({ ok: true, job });
});

app.post("/api/gist100/vgram-boost", requireGist100Auth, async (req, res) => {
  if (GIST100_LAGOS_GIST_ONLY) {
    return res.status(403).json({ error: "Vgram is temporarily disabled — only Lagos Gist is active for now." });
  }
  const scope = req.gistScope;
  const curJob = gist100ActiveJobs[scope];
  if (curJob && (curJob.status === "RUNNING" || curJob.status === "PAUSED")) {
    return res.status(409).json({ error: "A job is already running. Pause or Stop it first." });
  }
  const postId = String(req.body?.postId || "").trim();
  const comments = Array.isArray(req.body?.comments) ? req.body.comments.map((s) => String(s || "").trim()).filter(Boolean) : [];
  if (!postId) return res.status(400).json({ error: "Vgram postId required" });

  const pool = await loadGist100Pool(scope);
  const ready = pool.filter((a) => a.cookie || a.password);
  const count = Math.min(ready.length, Math.max(1, Math.floor(Number(req.body?.count) || ready.length)));
  const chosen = ready.slice(0, count);
  const job = {
    id: "g100v_" + Date.now(),
    type: "vgram",
    postId,
    status: "RUNNING",
    phase: `Vgram boosting 0/${chosen.length}`,
    paused: false,
    stopped: false,
    done: 0,
    total: chosen.length,
    likesOk: 0,
    registsOk: 0,
    posted: 0,
    errors: [],
    sampleIds: [],
    logs: [`[${new Date().toLocaleTimeString()}] Starting Vgram boost on ${postId} (${chosen.length} accounts)`]
  };
  gist100ActiveJobs[scope] = job;

  (async () => {
    const pushLog = (msg) => {
      job.logs.push(`[${new Date().toLocaleTimeString()}] ${msg}`);
      if (job.logs.length > 40) job.logs.shift();
    };
    const callVgram = async (acc, bodyObj, poolDirtyRef) => {
      const doPost = (cookie) => fetch("https://lagoslife.app/api/vgram", {
        method: "POST",
        headers: { cookie, "content-type": "application/json", accept: "application/json", origin: "https://lagoslife.app", referer: "https://lagoslife.app/", "user-agent": "Mozilla/5.0" },
        body: JSON.stringify(bodyObj),
        signal: AbortSignal.timeout(12000)
      });
      let r = acc.cookie ? await doPost(acc.cookie).catch(() => null) : null;
      if ((!r || r.status === 401) && acc.password) {
        const rel = await loginGist100Account(acc.username, acc.password);
        if (rel.ok) { acc.cookie = rel.cookie; acc.ok = true; poolDirtyRef.dirty = true; r = await doPost(acc.cookie).catch(() => null); }
      }
      return r;
    };

    const poolDirtyRef = { dirty: false };
    const batchSize = 10;
    for (let i = 0; i < chosen.length; i += batchSize) {
      await waitWhilePaused(job);
      if (job.stopped) break;
      await Promise.all(chosen.slice(i, i + batchSize).map(async (acc, bIdx) => {
        if (job.stopped) return;
        const rl = await callVgram(acc, { a: "like", id: postId }, poolDirtyRef);
        if (rl && rl.ok) job.likesOk++;
        if (comments.length && !job.stopped) {
          const text = comments[(i + bIdx) % comments.length];
          const rc = await callVgram(acc, { a: "comment", id: postId, text }, poolDirtyRef);
          if (rc && rc.ok) job.registsOk++;
        }
        job.done++;
      }));
      job.phase = `Vgram ${job.done}/${job.total}`;
      pushLog(`Batch ${job.done}/${job.total} (❤️ ${job.likesOk} · 💬 ${job.registsOk})`);
    }
    job.status = job.stopped ? "STOPPED" : "COMPLETED";
    job.phase = `${job.status} (${job.done}/${job.total})`;
    if (poolDirtyRef.dirty) await saveGist100Pool(pool, scope).catch(() => {});
  })();

  res.json({ ok: true, job });
});

app.post("/api/gist100/follow", requireGist100Auth, async (req, res) => {
  const scope = req.gistScope;
  const curJob = gist100ActiveJobs[scope];
  if (curJob && (curJob.status === "RUNNING" || curJob.status === "PAUSED")) {
    return res.status(409).json({ error: "A job is already running. Pause or Stop it first." });
  }
  const targetUser = String(req.body?.username || "").trim().replace(/^@/, "");
  if (!targetUser) return res.status(400).json({ error: "username required" });

  const pool = await loadGist100Pool(scope);
  const ready = pool.filter((a) => a.cookie || a.password);
  const active = ready.find((a) => a.cookie) || ready[0];
  if (!active) return res.status(400).json({ error: "No active accounts in pool" });

  const pr = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(targetUser)}`, {
    headers: { cookie: active.cookie, accept: "application/json" },
    signal: AbortSignal.timeout(10000)
  }).catch(() => null);
  const pd = pr ? await pr.json().catch(() => ({})) : {};
  const match = (pd?.players || []).find((p) => String(p.username || "").toLowerCase() === targetUser.toLowerCase()) || (pd?.players || [])[0];
  if (!match) return res.status(404).json({ error: `Player @${targetUser} not found` });

  const count = Math.min(ready.length, Math.max(1, Math.floor(Number(req.body?.count) || ready.length)));
  const chosen = ready.slice(0, count);
  const job = {
    id: "g100f_" + Date.now(),
    type: "follow",
    postId: match.id,
    status: "RUNNING",
    phase: `Following @${match.username} 0/${chosen.length}`,
    paused: false,
    stopped: false,
    done: 0,
    total: chosen.length,
    likesOk: 0,
    registsOk: 0,
    posted: 0,
    errors: [],
    sampleIds: [],
    logs: [`[${new Date().toLocaleTimeString()}] Following @${match.username} (${match.id}) with ${chosen.length} accounts`]
  };
  gist100ActiveJobs[scope] = job;

  (async () => {
    const pushLog = (msg) => {
      job.logs.push(`[${new Date().toLocaleTimeString()}] ${msg}`);
      if (job.logs.length > 40) job.logs.shift();
    };
    const poolDirtyRef = { dirty: false };
    const batchSize = 15;
    for (let i = 0; i < chosen.length; i += batchSize) {
      await waitWhilePaused(job);
      if (job.stopped) break;
      await Promise.all(chosen.slice(i, i + batchSize).map(async (acc) => {
        if (job.stopped) return;
        const r = await gist100FetchWithRelogin(acc, { action: "follow", id: match.id, on: true }, poolDirtyRef);
        if (r && r.ok) job.likesOk++; else if (job.errors.length < 30) job.errors.push(`${acc.username}: follow HTTP ${r?.status || 0}`);
        job.done++;
      }));
      job.phase = `Followed @${match.username}: ${job.likesOk}/${job.total}`;
      pushLog(`Batch ${job.done}/${job.total} (👥 ${job.likesOk} followed)`);
    }
    job.status = job.stopped ? "STOPPED" : "COMPLETED";
    job.phase = `${job.status} (${job.likesOk}/${job.total} followed)`;
    if (poolDirtyRef.dirty) await saveGist100Pool(pool, scope).catch(() => {});
  })();

  res.json({ ok: true, job, player: { id: match.id, username: match.username } });
});

// -------------------------------------------------------------
// Team Creator Userscript & Auto-Submit (/team)
// -------------------------------------------------------------
app.get("/team", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "team.html"));
});

app.get("/team/creator.user.js", (req, res) => {
  const host = req.get("host") || "moneysender.onrender.com";
  const proto = req.get("x-forwarded-proto") || req.protocol || "https";
  const baseUrl = `${proto}://${host}`;
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.send(`// ==UserScript==
// @name         VatarVerse Team Auto-Creator
// @namespace    ${baseUrl}
// @version      1.0.0
// @description  Auto-fills creative signups, auto-submits after Turnstile, uploads to team pool, and resets for the next account.
// @match        https://vatarverse.com/*
// @match        https://lagoslife.app/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      moneysender.onrender.com
// @connect      send.tomiwabuilds.online
// @connect      localhost
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';
  const API_SUBMIT = '${baseUrl}/api/gist100/team-submit';
  const PASS = 'A12d3f4g5h6';
  const DOMAINS = ['gmail.com', 'yahoo.com', 'outlook.com', 'icloud.com', 'proton.me', 'mail.com'];
  const W1 = ['tunde','segun','chidi','kemi','bola','zainab','femi','amaka','dare','yemi','sadiq','ifeanyi','tobi','korede','damilola','ifeoma','gbenga','kunle','temi','ayo','nosa','efosa','ebuka','chinedu','sola','wale','bisi','ronke','deji','lara','eniola','ore','fisayo','kayode','seun','funke','kofi','kwame','ama','kojo','amina'];
  const W2 = ['vibes','wave','gold','spark','flash','nova','blaze','pulse','zen','lux','prime','royal','ace','star','drip','crown','glow','swift','bold','pure','rich','flex','king','boss','chief','pro','mint','sky','reef','jade','opal','onyx','storm','drift','echo','peak','edge','core','flux','halo'];

  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const genUser = () => {
    const a = pick(W1), b = pick(W2), sep = Math.random() < 0.45 ? '_' : '';
    const cap = Math.random() < 0.5 ? a[0].toUpperCase() + a.slice(1) : a;
    return cap + sep + b + Math.floor(1000 + Math.random() * 8999);
  };
  const genEmail = () => pick(W1) + '.' + pick(W2) + Math.random().toString(36).slice(2, 5) + Math.floor(1000 + Math.random() * 8999) + '@' + pick(DOMAINS);

  let enabled = GM_getValue('ll_team_on', false);
  let teamName = GM_getValue('ll_team_name', '');
  let teamKey = GM_getValue('ll_team_key', '');
  let myCount = GM_getValue('ll_team_cnt', 0);
  let currentCreds = null;
  let filledOnce = false;
  let handlingSuccess = false;

  // Hook fetch immediately to detect /api/auth/register 200 OK
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const res = await origFetch.apply(this, args);
    try {
      const url = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');
      const method = (args[1]?.method || 'GET').toUpperCase();
      if (enabled && !handlingSuccess && url.includes('/api/auth/register') && method === 'POST' && res.ok) {
        handlingSuccess = true;
        const clone = res.clone();
        const data = await clone.json().catch(() => ({}));
        const creds = currentCreds || { username: data?.user?.username || '', email: '', password: PASS };
        myCount++;
        GM_setValue('ll_team_cnt', myCount);
        GM_xmlhttpRequest({
          method: 'POST',
          url: API_SUBMIT,
          headers: { 'Content-Type': 'application/json' },
          data: JSON.stringify({
            username: data?.user?.username || creds.username,
            password: creds.password,
            email: creds.email,
            uid: data?.user?.id || '',
            teamMember: teamName || 'Team',
            teamKey
          }),
          onload: async () => {
            await origFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
            try { localStorage.clear(); sessionStorage.clear(); } catch {}
            location.replace('https://vatarverse.com/');
          },
          onerror: async () => {
            await origFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
            try { localStorage.clear(); sessionStorage.clear(); } catch {}
            location.replace('https://vatarverse.com/');
          }
        });
      }
    } catch {}
    return res;
  };

  function setVal(el, val) {
    if (!el) return;
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    desc.set.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function renderPanel() {
    if (document.getElementById('ll-team-panel') || !document.body) return;
    const box = document.createElement('div');
    box.id = 'll-team-panel';
    box.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:14px;padding:12px;width:230px;font:12px/1.4 system-ui,sans-serif;box-shadow:0 10px 28px rgba(15,23,42,.16)';
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>Team Creator</b><span id="ll-cnt" style="background:#eef2ff;color:#4f46e5;padding:2px 8px;border-radius:999px;font-weight:700">' + myCount + '</span></div>' +
      '<input id="ll-tn" placeholder="Your Name" value="' + (teamName || '') + '" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:5px;font-size:12px"/>' +
      '<input id="ll-tk" type="password" placeholder="Team Code (3890)" value="' + (teamKey || '') + '" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:8px;font-size:12px"/>' +
      '<button id="ll-tog" style="width:100%;padding:8px;border:0;border-radius:8px;font-weight:700;cursor:pointer;color:#fff;background:' + (enabled ? '#059669' : '#4f46e5') + '">' + (enabled ? 'RUNNING (Click to Stop)' : 'START AUTO-CREATOR') + '</button>';
    document.body.appendChild(box);
    document.getElementById('ll-tog').onclick = () => {
      teamName = document.getElementById('ll-tn').value.trim();
      teamKey = document.getElementById('ll-tk').value.trim();
      if (!teamName || !teamKey) { alert('Enter Your Name and Team Code first'); return; }
      enabled = !enabled;
      GM_setValue('ll_team_name', teamName);
      GM_setValue('ll_team_key', teamKey);
      GM_setValue('ll_team_on', enabled);
      location.reload();
    };
  }

  setInterval(() => {
    renderPanel();
    if (!enabled || handlingSuccess) return;

    const btns = [...document.querySelectorAll('button, a, [role="button"]')];
    const accept = btns.find((b) => /^accept$/i.test((b.textContent || '').trim()));
    if (accept) accept.click();

    const pw = document.querySelector('input[type="password"]');
    if (!pw || pw.offsetParent === null) {
      const signup = btns.find((b) => /^sign\\s*up(\\s*free)?$/i.test((b.textContent || '').trim()));
      if (signup) signup.click();
      return;
    }

    if (!filledOnce) {
      filledOnce = true;
      const username = genUser();
      const email = genEmail();
      currentCreds = { username, email, password: PASS };
      const inputs = [...document.querySelectorAll('input')];
      for (const el of inputs) {
        if (el.offsetParent === null) continue;
        const k = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.placeholder || '') + ' ' + (el.type || '')).toLowerCase();
        if (el.type === 'password') setVal(el, PASS);
        else if (el.type === 'email' || k.includes('email')) setVal(el, email);
        else if (k.includes('user') || k.includes('handle')) setVal(el, username);
        else if (k.includes('name')) setVal(el, username);
        else if (el.type === 'checkbox' && !el.checked) el.click();
      }
      const selects = [...document.querySelectorAll('select')].filter((s) => s.offsetParent !== null);
      for (const sel of selects) {
        const opts = [...sel.options].filter((o) => o.value && !o.disabled);
        if (!opts.length) continue;
        const ft = (sel.options[0]?.textContent || '').toLowerCase();
        if (ft.includes('year') || opts.some((o) => /^(19\\d\\d|20\\d\\d)$/.test(o.value))) {
          const yrs = opts.filter((o) => Number(o.value) >= 1990 && Number(o.value) <= 2004);
          setVal(sel, pick(yrs.length ? yrs : opts).value);
        } else if (ft.includes('day') || opts.length >= 28) {
          const days = opts.filter((o) => Number(o.value) >= 1 && Number(o.value) <= 28);
          setVal(sel, pick(days.length ? days : opts).value);
        } else {
          setVal(sel, pick(opts).value);
        }
      }
      window.scrollTo(0, document.body.scrollHeight);
      document.querySelectorAll('div, form, main').forEach((el) => {
        if (el.scrollHeight > el.clientHeight + 20) el.scrollTop = el.scrollHeight;
      });
    }

    // Watch for human-completed Turnstile -> auto-click Create account & Confirm
    const visBtns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null && !b.disabled);
    const confirmBtn = visBtns.find((b) => /^confirm\\b|yes,?\\s*confirm/i.test((b.textContent || '').trim()));
    if (confirmBtn && !confirmBtn.dataset.llC) {
      confirmBtn.dataset.llC = '1';
      confirmBtn.click();
      return;
    }
    const cf = document.querySelector('input[name="cf-turnstile-response"]');
    if (cf && cf.value && cf.value.trim().length > 10) {
      const createBtn = visBtns.find((b) => /create\\s*account/i.test((b.textContent || '').trim()));
      if (createBtn && !createBtn.dataset.llC) {
        createBtn.dataset.llC = '1';
        createBtn.click();
        setTimeout(() => { delete createBtn.dataset.llC; }, 3000);
      }
    }
  }, 300);
})();
`);
});

app.get("/api/gist100/team-stats", async (req, res) => {
  const counts = await getJsonSetting("gist100_team_counts", {});
  const clientPool = await loadGist100Pool("client");
  const personalPool = await loadGist100Pool("personal");
  res.json({ counts: counts || {}, totalPool: clientPool.length, personalPool: personalPool.length });
});

app.post("/api/gist100/team-submit", async (req, res) => {
  const teamKey = String(req.body?.teamKey || "").trim();
  let scope = null;
  if (teamKey === GIST100_PASSCODE) scope = "client";
  else if (teamKey === GIST_PERSONAL_PASSCODE) scope = "personal";
  if (!scope) {
    return res.status(401).json({ error: "Invalid team code" });
  }
  const username = String(req.body?.username || "").trim().replace(/^@/, "");
  const password = String(req.body?.password || "").trim();
  const uid = String(req.body?.uid || "").trim();
  const teamMember = String(req.body?.teamMember || "Team").trim().slice(0, 40);
  if (!username || !password) return res.status(400).json({ error: "username and password required" });

  const login = await loginGist100Account(username, password);
  let pool = await loadGist100Pool(scope);
  if (scope === "client" && pool.length >= GIST100_CLIENT_CAP) {
    scope = "personal";
    pool = await loadGist100Pool("personal");
  }
  const map = new Map(pool.map((a) => [String(a.username || "").toLowerCase(), a]));
  map.set(username.toLowerCase(), {
    username,
    password,
    uid: login.uid || uid,
    cookie: login.cookie || "",
    ok: login.ok,
    teamMember
  });
  const merged = [...map.values()];
  await saveGist100Pool(merged, scope);

  const counts = await getJsonSetting("gist100_team_counts", {});
  const nextCounts = (counts && typeof counts === "object") ? counts : {};
  nextCounts[teamMember] = Number(nextCounts[teamMember] || 0) + 1;
  await setJsonSetting("gist100_team_counts", nextCounts);

  res.json({ ok: true, scope, totalPool: merged.length, count: nextCounts[teamMember] });
});

// Start Server — bind HTTP port immediately so Render health checks never 502 while DB/jobs initialize
app.listen(PORT, "0.0.0.0", () => {
  console.log("==================================================");
  console.log(`🛡️ Master Treasury Cloud Vault online at http://localhost:${PORT}`);
  console.log(`🔒 Vault Authentication Mode: STRICT SESSION ISOLATION`);
  console.log("==================================================");
});

initDb()
  .then(() => ensureGistPoolSplit())
  .then(() => resumeInterruptedJobsOnBoot())
  .catch((err) => console.error("⚠️ Startup DB/recovery error:", err.message));
