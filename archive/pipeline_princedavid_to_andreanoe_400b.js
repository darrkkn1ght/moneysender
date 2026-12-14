import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./balances_princedavid_to_andreanoe_400b.json";
const LOG_FILE = "./princedavid_to_andreanoe_400b.log";

const TARGET_ID = "e9adf1c299d140aa967b";
const TARGET_NAME = "andreanoe";
const TOTAL_TARGET = 400_000_000_000; // 400B
const CHUNK = 10_000_000_000;         // 10B per tx
const DELAY_MS = 25_500;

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
      sender: "princedavid",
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

async function sendTransaction(cookie, targetId, amount) {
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
      body: JSON.stringify({ to: targetId, amount })
    });

    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function main() {
  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const prince = accounts.find(a => a.user === "princedavid");

  if (!prince || !prince.cookie) {
    log("❌ princedavid account or cookie missing!");
    process.exit(1);
  }

  log(`🚀 Starting ₦400B Extension Pipeline: @princedavid ➔ @${TARGET_NAME} (${TARGET_ID})...`);

  while (true) {
    const state = loadState();
    if (state.totalDelivered >= state.totalTarget || state.remaining <= 0) {
      log(`🏆 ₦400B Extension Goal Achieved! Total Delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B`);
      break;
    }

    const amountToSend = Math.min(CHUNK, state.remaining);
    const result = await sendTransaction(prince.cookie, TARGET_ID, amountToSend);

    if (result.ok) {
      state.totalDelivered += amountToSend;
      state.remaining -= amountToSend;
      state.txCount += 1;
      state.lastTx = result.data?.id || null;
      saveState(state);

      const pct = ((state.totalDelivered / state.totalTarget) * 100).toFixed(1);
      const grandTotal = 600_000_000_000 + state.totalDelivered;
      log(`✅ [@princedavid ➔ @${TARGET_NAME}] Tx #${state.txCount}: Sent ₦${(amountToSend / 1e9).toFixed(1)}B | Current Batch: ₦${(state.totalDelivered / 1e9).toFixed(1)}B / ₦${(state.totalTarget / 1e9).toFixed(1)}B (${pct}%) | Grand Total Delivered to Andrea: ₦${(grandTotal / 1e9).toFixed(1)}B / ₦1000.0B`);

      if (state.remaining <= 0) {
        log(`🎉 ₦400B extension to @${TARGET_NAME} complete! Grand Total is now ₦1 Trillion!`);
        break;
      }

      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⚠️ [@princedavid] Rate limit (429). Backing off 15s...`);
      await sleep(15_000);
    } else if (result.status === 401) {
      log(`🚨 [@princedavid] Session expired (401)! Halting pipeline.`);
      break;
    } else {
      log(`⚠️ [@princedavid] Transfer failed (${result.status}): ${JSON.stringify(result.data || result.error)}. Retrying in 6s...`);
      await sleep(6_000);
    }
  }
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
