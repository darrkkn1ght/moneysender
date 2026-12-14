import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./balances_danyeko_to_0147isreal_1t.json";
const LOG_FILE = "./danyeko_to_0147isreal_1t.log";

const TARGET_ID = "d118352e6040409494f8";
const TARGET_NAME = "0147isreal"; // David Aleke
const TOTAL_TARGET = 1_000_000_000_000; // 1 Trillion
const CHUNK = 10_000_000_000;          // 10B per tx (100 txs total)
const DELAY_MS = 20_500;              // 20.5s turbo interval (~21s game cycle)
const RAPID_RETRY_MS = 2_500;         // 2.5s quick retry on 429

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
      sender: "danyeko",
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
  const danyeko = accounts.find(a => a.user === "danyeko" || a.id === "acc_8");

  if (!danyeko || !danyeko.cookie) {
    log("❌ danyeko account or cookie missing!");
    process.exit(1);
  }

  log(`========================================================`);
  log(`⚡ TURBO ₦1 TRILLION PIPELINE: @danyeko ➔ @${TARGET_NAME} (David Aleke)`);
  log(`   Target ID: ${TARGET_ID}`);
  log(`   Total Target: ₦${(TOTAL_TARGET / 1e12).toFixed(1)}T (100 x ₦10B chunks)`);
  log(`   Timing: 20.5s turbo interval | Rapid 2.5s retry on 429`);
  log(`========================================================\n`);

  while (true) {
    const state = loadState();
    if (state.totalDelivered >= state.totalTarget || state.remaining <= 0) {
      log(`🏆 1 Trillion Goal from @danyeko to @${TARGET_NAME} Fully Achieved! Delivered: ₦${(state.totalDelivered / 1e12).toFixed(2)}T`);
      break;
    }

    const amountToSend = Math.min(CHUNK, state.remaining);
    const txIndex = state.txCount + 1;
    const totalTxs = Math.ceil(state.totalTarget / CHUNK);

    log(`[${txIndex}/${totalTxs}] Sending ₦${(amountToSend / 1e9).toFixed(1)}B chunk from @danyeko to @${TARGET_NAME}...`);
    const result = await sendTransaction(danyeko.cookie, TARGET_ID, amountToSend);

    if (result.ok) {
      state.totalDelivered += amountToSend;
      state.remaining -= amountToSend;
      state.txCount += 1;
      state.lastTx = result.data?.id || null;
      saveState(state);

      const pct = ((state.totalDelivered / state.totalTarget) * 100).toFixed(1);
      log(`✅ [@danyeko ➔ @${TARGET_NAME}] Tx #${state.txCount}/${totalTxs}: Sent ₦${(amountToSend / 1e9).toFixed(1)}B | Progress: ${pct}% | Delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B / ₦${(state.totalTarget / 1e12).toFixed(1)}T | Remaining: ₦${(state.remaining / 1e9).toFixed(1)}B`);

      if (state.remaining <= 0) {
        log(`🎉 All ₦1 Trillion successfully transferred from @danyeko to @${TARGET_NAME}!`);
        break;
      }

      log(`⚡ Turbo delay ${DELAY_MS / 1000}s before next chunk...\n`);
      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⏳ Rate limit (429) hit on @danyeko. Rapid re-check in ${RAPID_RETRY_MS / 1000}s...`);
      await sleep(RAPID_RETRY_MS);
    } else {
      const errMsg = result.data?.error || result.data?.message || result.error || `HTTP ${result.status}`;
      log(`❌ Notice (${result.status || 'Network'}): ${errMsg}`);

      if (result.status === 400 && (String(errMsg).toLowerCase().includes("need") || String(errMsg).toLowerCase().includes("money") || String(errMsg).toLowerCase().includes("balance"))) {
        log(`🛑 Insufficient treasury balance on @danyeko. Pipeline stopped.`);
        break;
      }

      log(`🔄 Retrying in 5s to see transfer through...`);
      await sleep(5000);
    }
  }
}

main().catch(console.error);
