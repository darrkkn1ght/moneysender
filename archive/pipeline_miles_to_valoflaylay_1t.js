import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./balances_miles_to_valoflaylay_1t.json";
const LOG_FILE = "./miles_to_valoflaylay_1t.log";

const TARGET_ID = "ec632d260210437caf6d";
const TARGET_NAME = "valoflaylay";
const TOTAL_TARGET = 1_000_000_000_000; // 1 Trillion
const CHUNK = 10_000_000_000;          // 10B per tx
const DELAY_MS = 25_500;
const PIN = "4343";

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
    return {
      targetId: TARGET_ID,
      targetUsername: TARGET_NAME,
      sender: "milespete",
      totalTarget: TOTAL_TARGET,
      totalDelivered: 0,
      txCount: 0,
      remaining: TOTAL_TARGET
    };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendTransaction(cookie, targetId, amount, pin) {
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
      body: JSON.stringify({ to: targetId, amount, pin })
    });

    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function main() {
  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete");

  if (!miles || !miles.cookie) {
    log("❌ milespete account or cookie missing!");
    process.exit(1);
  }

  log(`🚀 Starting ₦1 Trillion Pipeline: @milespete ➔ @${TARGET_NAME} (${TARGET_ID})...`);

  while (true) {
    const state = loadState();
    if (state.totalDelivered >= state.totalTarget || state.remaining <= 0) {
      log(`🏆 1 Trillion Goal Achieved! Total Delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B`);
      break;
    }

    const amountToSend = Math.min(CHUNK, state.remaining);
    const result = await sendTransaction(miles.cookie, TARGET_ID, amountToSend, PIN);

    if (result.ok) {
      state.totalDelivered += amountToSend;
      state.remaining -= amountToSend;
      state.txCount += 1;
      state.lastTx = result.data?.id || null;
      saveState(state);

      const pct = ((state.totalDelivered / state.totalTarget) * 100).toFixed(1);
      log(`✅ [@milespete ➔ @${TARGET_NAME}] Tx #${state.txCount}: Sent ₦${(amountToSend / 1e9).toFixed(1)}B | Delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B / ₦${(state.totalTarget / 1e9).toFixed(1)}B (${pct}%) | Remaining: ₦${(state.remaining / 1e9).toFixed(1)}B`);

      if (state.remaining <= 0) {
        log(`🎉 ₦1 Trillion transfer to @${TARGET_NAME} complete!`);
        break;
      }

      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⚠️ [@milespete] Rate limit (429). Backing off 15s...`);
      await sleep(15_000);
    } else if (result.status === 401) {
      log(`🚨 [@milespete] Session expired (401)! Halting pipeline.`);
      break;
    } else {
      log(`⚠️ [@milespete] Transfer failed (${result.status}): ${JSON.stringify(result.data || result.error)}. Retrying in 6s...`);
      await sleep(6_000);
    }
  }
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
