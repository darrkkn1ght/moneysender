import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./balances_miles_to_yycee23_1t.json";
const LOG_FILE = "./pipeline_miles_to_yycee23_1t.log";

const TARGET_ID = "701cde51cc244e88b190";
const TARGET_NAME = "yycee23";
const CHUNK = 10_000_000_000; // 10B per tx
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
      target: TARGET_ID,
      username: TARGET_NAME,
      totalTarget: 1_000_000_000_000,
      totalDelivered: 0,
      txCount: 0,
      remaining: 1_000_000_000_000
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
    log("❌ Miles Pete account not found or cookie missing!");
    process.exit(1);
  }

  log(`🚀 Starting ₦1 Trillion Pipeline from @milespete to @${TARGET_NAME} (${TARGET_ID})...`);

  while (true) {
    const state = loadState();
    if (state.totalDelivered >= state.totalTarget || state.remaining <= 0) {
      log(`🏆 1 Trillion Goal fully achieved! Total Delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B`);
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
      log(`✅ Sent ₦${(amountToSend / 1e9).toFixed(1)}B (Tx #${state.txCount}). Delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B / ₦${(state.totalTarget / 1e9).toFixed(1)}B (${pct}%) | Remaining: ₦${(state.remaining / 1e9).toFixed(1)}B`);

      if (state.remaining <= 0) {
        log(`🎉 1 Trillion transfer to @${TARGET_NAME} complete!`);
        break;
      }

      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⚠️ Rate limit (429) encountered. Backing off for 15s...`);
      await sleep(15_000);
    } else if (result.status === 401) {
      log(`🚨 Session expired (401)! Halting pipeline.`);
      break;
    } else {
      log(`⚠️ Transfer failed (Status ${result.status}): ${JSON.stringify(result.data || result.error)}. Retrying in 6s...`);
      await sleep(6_000);
    }
  }
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
