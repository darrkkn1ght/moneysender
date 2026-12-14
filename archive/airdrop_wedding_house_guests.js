import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./wedding_guests_cash_state.json";
const LOG_FILE = "./wedding_guests_cash.log";

// Payout per guest
const AMOUNT_B = Number(process.env.AMOUNT_B) || 100; 
const AMOUNT = AMOUNT_B * 1_000_000_000;

const PIN = "4343";
const NOTE = process.env.NOTE || "Thanks for celebrating with us at our wedding! 💍🍾";
const BASE_COOLDOWN_MS = Number(process.env.COOLDOWN_MS) || 22000; // 22s cooldown between transfers

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + "\n");
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { sent: {}, queue: [] };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function roomSay(cookie, hostUid, text) {
  try {
    await fetch("https://lagoslife.app/api/room", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ host: hostUid, text })
    });
  } catch {}
}

async function sendMoney(cookie, targetId, amount, note) {
  const idempotencyKey = crypto.randomUUID();
  try {
    const resp = await fetch("https://lagoslife.app/api/send", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "idempotency-key": idempotencyKey,
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ to: targetId, amount, note, pin: PIN })
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function scanCurrentRoomGuests(cookie, hostUid) {
  const guestsMap = new Map();

  // 1. Room messages
  try {
    const res = await fetch(`https://lagoslife.app/api/room?host=${hostUid}&since=0`, {
      headers: { cookie, accept: "application/json", "user-agent": "Mozilla/5.0" }
    });
    if (res.ok) {
      const data = await res.json();
      (data.messages || []).forEach(m => {
        if (m.from && m.from !== hostUid) {
          guestsMap.set(m.from, { id: m.from, username: m.username || "" });
        }
      });
    }
  } catch (e) {
    log("Room scan error: " + e.message);
  }

  // 2. Spray Feed
  try {
    const res = await fetch(`https://lagoslife.app/api/spray/party?host=${hostUid}`, {
      headers: { cookie, accept: "application/json", "user-agent": "Mozilla/5.0" }
    });
    if (res.ok) {
      const data = await res.json();
      (data.recent || []).forEach(s => {
        if (s.from && s.from !== hostUid) guestsMap.set(s.from, { id: s.from, username: s.fromName || "" });
        if (s.to && s.to !== hostUid) guestsMap.set(s.to, { id: s.to, username: s.toName || "" });
      });
    }
  } catch (e) {}

  return [...guestsMap.values()];
}

async function main() {
  log("========================================================================");
  log("🍾 MILESPETE CONTINUOUS WEDDING & HOUSE AIRDROP DAEMON (₦100B PER GUEST)");
  log("========================================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

  if (!miles || !miles.cookie) {
    log("❌ Miles Pete account or cookie not found!");
    process.exit(1);
  }

  const cookie = miles.cookie;

  // Continuous monitoring loop
  while (true) {
    const state = loadState();
    const guests = await scanCurrentRoomGuests(cookie, miles.uid);
    const unpaidGuests = guests.filter(g => !state.sent[g.id]);

    log(`📡 Live scan: ${guests.length} total active attendees (${unpaidGuests.length} newly waiting for payout)`);

    if (unpaidGuests.length === 0) {
      log("💤 All current attendees are paid! Sleeping 15s before re-checking for new arrivals...");
      await sleep(15000);
      continue;
    }

    for (const guest of unpaidGuests) {
      const uid = guest.id;
      const username = guest.username ? `@${guest.username}` : uid;

      log(`💸 Dispatching ₦${AMOUNT_B}B to ${username} (${uid})...`);

      let delivered = false;
      while (!delivered) {
        const res = await sendMoney(cookie, uid, AMOUNT, NOTE);

        if (res.ok) {
          log(`   ✅ Successfully sent ₦${AMOUNT_B}B to ${username}! Tx: ${res.data?.id}`);
          state.sent[uid] = {
            at: new Date().toISOString(),
            username: guest.username,
            amount: AMOUNT,
            tx: res.data?.id
          };
          saveState(state);
          delivered = true;

          // Announce in room
          await roomSay(cookie, miles.uid, `Gifted ₦${AMOUNT_B}B to ${username} 💸🥂 Enjoy!`);

          log(`   ⏳ Cooldown: ${Math.round(BASE_COOLDOWN_MS / 1000)}s before next transfer...`);
          await sleep(BASE_COOLDOWN_MS);
        } else {
          const errMsg = res.data?.error || `HTTP ${res.status}`;
          log(`   ⚠️ Notice for ${username}: ${errMsg}`);

          if (errMsg.toLowerCase().includes("wait a minute") || errMsg.toLowerCase().includes("too many") || res.status === 429) {
            log(`   ⏳ Rate limit hit. Pausing 62s...`);
            await sleep(62000);
          } else {
            log(`   ❌ Permanent transfer error for ${username}: ${errMsg}.`);
            break;
          }
        }
      }
    }
  }
}

main().catch(err => {
  log(`❌ Fatal daemon error: ${err.stack || err}`);
});
