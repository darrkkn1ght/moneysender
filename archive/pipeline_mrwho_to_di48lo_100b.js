import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./balances_mrwho_to_di48lo_100b.json";
const LOG_FILE = "./mrwho_to_di48lo_100b.log";

const TARGET_ID = "442de60d2b854bb1b931";
const TARGET_NAME = "DI48LO";
const TOTAL_TARGET = 100_000_000_000; // 100B
const CHUNK = 10_000_000_000;        // 10B per tx
const DELAY_MS = 25_000;             // 25.0s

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
      sender: "mr_who",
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
  const mrwho = accounts.find(a => a.user === "mr_who");

  if (!mrwho || !mrwho.cookie) {
    log("❌ mr_who account or cookie missing!");
    process.exit(1);
  }

  log(`🚀 Starting ₦100B Delivery: @mr_who ➔ @${TARGET_NAME} (${TARGET_ID})...`);

  while (true) {
    const state = loadState();
    if (state.totalDelivered >= state.totalTarget || state.remaining <= 0) {
      log(`🏆 ₦100B Goal Achieved! Total Delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B`);
      break;
    }

    const amountToSend = Math.min(CHUNK, state.remaining);
    const result = await sendTransaction(mrwho.cookie, TARGET_ID, amountToSend);

    if (result.ok) {
      state.totalDelivered += amountToSend;
      state.remaining -= amountToSend;
      state.txCount += 1;
      state.lastTx = result.data?.id || null;
      saveState(state);

      const pct = ((state.totalDelivered / state.totalTarget) * 100).toFixed(1);
      log(`✅ [@mr_who ➔ @${TARGET_NAME}] Tx #${state.txCount}: Sent ₦${(amountToSend / 1e9).toFixed(1)}B | Delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B / ₦${(state.totalTarget / 1e9).toFixed(1)}B (${pct}%) | Remaining: ₦${(state.remaining / 1e9).toFixed(1)}B`);

      if (state.remaining <= 0) {
        log(`🎉 ₦100B delivery to @${TARGET_NAME} is 100% COMPLETE!`);
        break;
      }

      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⚠️ [@mr_who] Rate limit (429). Backing off 15s...`);
      await sleep(15_000);
    } else if (result.status === 401) {
      log(`🚨 [@mr_who] Session expired (401)! Halting pipeline.`);
      break;
    } else {
      log(`⚠️ [@mr_who] Transfer failed (${result.status}): ${JSON.stringify(result.data || result.error)}. Retrying in 6s...`);
      await sleep(6_000);
    }
  }
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
