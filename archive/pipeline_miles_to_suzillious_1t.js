import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./balances_miles_to_suzillious_1t.json";
const LOG_FILE = "./miles_to_suzillious_1t.log";

const TARGET_ID = "9ec1e08354ef4accb487";
const TARGET_NAME = "suzillious"; // Suzy
const TOTAL_TARGET = 1_000_000_000_000; // 1 Trillion
const CHUNK = 10_000_000_000;          // 10B per tx (100 txs total)
const DELAY_MS = 26_000;              // 26s safe interval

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
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

  if (!miles || !miles.cookie) {
    log("❌ milespete account or cookie missing!");
    process.exit(1);
  }

  log(`========================================================`);
  log(`🚀 Starting ₦1 Trillion Pipeline: @milespete ➔ @${TARGET_NAME} (Suzy)...`);
  log(`   Target ID: ${TARGET_ID}`);
  log(`   Total Target: ₦${(TOTAL_TARGET / 1e12).toFixed(1)}T (100 x ₦10B chunks)`);
  log(`   Delay: ${DELAY_MS / 1000}s between transfers`);
  log(`========================================================\n`);

  while (true) {
    const state = loadState();
    if (state.totalDelivered >= state.totalTarget || state.remaining <= 0) {
      log(`🏆 1 Trillion Goal Fully Achieved! Delivered: ₦${(state.totalDelivered / 1e12).toFixed(2)}T`);
      break;
    }

    const amountToSend = Math.min(CHUNK, state.remaining);
    const txIndex = state.txCount + 1;
    const totalTxs = Math.ceil(state.totalTarget / CHUNK);

    log(`[${txIndex}/${totalTxs}] Sending ₦${(amountToSend / 1e9).toFixed(1)}B chunk to @${TARGET_NAME}...`);
    const result = await sendTransaction(miles.cookie, TARGET_ID, amountToSend);

    if (result.ok) {
      state.totalDelivered += amountToSend;
      state.remaining -= amountToSend;
      state.txCount += 1;
      state.lastTx = result.data?.id || null;
      saveState(state);

      const pct = ((state.totalDelivered / state.totalTarget) * 100).toFixed(1);
      log(`✅ [Tx #${state.txCount}/${totalTxs}] Sent ₦${(amountToSend / 1e9).toFixed(1)}B | Progress: ${pct}% | Delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B / ₦${(state.totalTarget / 1e12).toFixed(1)}T | Remaining: ₦${(state.remaining / 1e9).toFixed(1)}B`);

      if (state.remaining <= 0) {
        log(`🎉 All ₦1 Trillion successfully transferred to @${TARGET_NAME}!`);
        break;
      }

      log(`⏳ Cooldown ${DELAY_MS / 1000}s before next chunk...\n`);
      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⚠️ Rate limit (429). Cooling down for 30s before auto-retry (Tx #${txIndex})...`);
      await sleep(30000);
    } else {
      const errMsg = result.data?.error || result.data?.message || result.error || `HTTP ${result.status}`;
      log(`❌ Notice (${result.status || 'Network'}): ${errMsg}`);

      if (result.status === 400 && (String(errMsg).toLowerCase().includes("need") || String(errMsg).toLowerCase().includes("money") || String(errMsg).toLowerCase().includes("balance"))) {
        log(`🛑 Insufficient treasury balance. Pipeline stopped.`);
        break;
      }

      log(`🔄 Retrying chunk in 15s to see transfer through...`);
      await sleep(15000);
    }
  }
}

main().catch(console.error);
