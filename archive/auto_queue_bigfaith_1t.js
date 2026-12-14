import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const DEBBIELAHOT_STATE = "./debbielahot_1t_state.json";
const STATE_FILE = "./bigfaith_1t_state.json";
const LOG_FILE = "./bigfaith_1t.log";

const TARGET_ID = "385e1142bb6340dfa648";
const TARGET_NAME = "bigfaith_esq";
const TOTAL_TARGET = 1_000_000_000_000; // 1 Trillion
const CHUNK = 10_000_000_000;            // 10 Billion per tx
const DELAY_MS = 25_500;
const RETRY_DELAY_MS = 6_000;
const MILES_PIN = "4343";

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
      totalDelivered: 0,
      target: TOTAL_TARGET,
      senders: {
        kvngdre: { sent: 0, target: 340_000_000_000, txCount: 0 },
        milespete: { sent: 0, target: 330_000_000_000, txCount: 0 },
        princedavid: { sent: 0, target: 330_000_000_000, txCount: 0 }
      }
    };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendTransaction(cookie, targetId, amount, pin = null) {
  const idempotencyKey = crypto.randomUUID();
  const body = { to: targetId, amount };
  if (pin) body.pin = pin;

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
      body: JSON.stringify(body)
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  } catch (err) {
    return { status: 0, error: err.message || String(err) };
  }
}

async function runWorker(accountKey, accInfo, pin, state) {
  const workerConfig = state.senders[accountKey];
  log(`🚀 [${accInfo.name}] Worker started! Quota: ₦${(workerConfig.target / 1e9).toFixed(0)}B (Sent: ₦${(workerConfig.sent / 1e9).toFixed(0)}B)`);

  while (workerConfig.sent < workerConfig.target && state.totalDelivered < state.target) {
    const amount = Math.min(CHUNK, workerConfig.target - workerConfig.sent, state.target - state.totalDelivered);
    if (amount <= 0) break;

    log(`💸 [${accInfo.name}] Sending ₦${(amount / 1e9).toFixed(0)}B to @${TARGET_NAME} (${TARGET_ID})...`);

    let attempts = 0;
    while (attempts < 6) {
      attempts++;
      const res = await sendTransaction(accInfo.cookie, TARGET_ID, amount, pin);

      if (res.status === 200) {
        workerConfig.sent += amount;
        workerConfig.txCount++;
        state.totalDelivered += amount;
        saveState(state);

        log(`   ✅ [${accInfo.name}] 10.00B DELIVERED! (Overall: ₦${(state.totalDelivered / 1e9).toFixed(0)}B / ₦1,000B | TX: ${res.data?.id || "ok"})`);

        if (workerConfig.sent < workerConfig.target && state.totalDelivered < state.target) {
          log(`   ⏳ [${accInfo.name}] Waiting ${(DELAY_MS / 1000).toFixed(1)}s for next send...`);
          await sleep(DELAY_MS);
        }
        break;
      } else if (res.status === 429) {
        log(`   ⏳ [${accInfo.name}] Rate limit (429). Retrying in ${(RETRY_DELAY_MS / 1000)}s...`);
        await sleep(RETRY_DELAY_MS);
      } else {
        const err = res.data?.error || JSON.stringify(res.data || res.error || "failed");
        log(`   ⚠️ [${accInfo.name}] Failed (${res.status}): ${err}`);
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  log(`🏁 [${accInfo.name}] Completed quota! Total sent: ₦${(workerConfig.sent / 1e9).toFixed(0)}B across ${workerConfig.txCount} TXs.`);
}

async function main() {
  log("==================================================");
  log(`⚡ AUTO-CHAIN: 1 TRILLION TURBO TO @${TARGET_NAME.toUpperCase()} ⚡`);
  log(`   Target UID:       ${TARGET_ID}`);
  log(`   Target Amount:    ₦1,000,000,000,000 (1.00T)`);
  log(`   Condition:        Waiting for @Debbielahot 1T to finish 100%`);
  log("==================================================");

  // Poll for Debbielahot completion
  while (true) {
    try {
      if (fs.existsSync(DEBBIELAHOT_STATE)) {
        const debState = JSON.parse(fs.readFileSync(DEBBIELAHOT_STATE, "utf8"));
        if ((debState.totalDelivered || 0) >= 1_000_000_000_000) {
          log("\n🎉 Debbielahot 1T transfer has completed 100%!");
          break;
        } else {
          const pct = (((debState.totalDelivered || 0) / 1e12) * 100).toFixed(1);
          log(`⏳ Waiting for Debbielahot: ₦${((debState.totalDelivered || 0) / 1e9).toFixed(0)}B / ₦1,000B (${pct}% done)...`);
        }
      }
    } catch (e) {}
    await sleep(15000); // Check every 15s
  }

  // Brief 5s cooldown before starting Bigfaith pipeline
  log("⏱️ Pausing 5 seconds for clean account handover...");
  await sleep(5000);

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const dre = accounts.find(a => a.user === "Kvngdre" || a.id === "acc_5");
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");
  const pd = accounts.find(a => a.user === "princedavid" || a.id === "acc_3");

  if (!dre || !miles || !pd) {
    log("❌ Required accounts missing!");
    process.exit(1);
  }

  const state = loadState();

  log(`\n🚀 FIRING 1 TRILLION TO @${TARGET_NAME.toUpperCase()} ACROSS ALL 3 ACCOUNTS!`);
  const p1 = runWorker("kvngdre", dre, null, state);
  const p2 = runWorker("milespete", miles, MILES_PIN, state);
  const p3 = runWorker("princedavid", pd, null, state);

  await Promise.all([p1, p2, p3]);

  log("\n==================================================");
  log(`🎉🎉🎉 1 TRILLION DELIVERED TO @${TARGET_NAME.toUpperCase()}! 🎉🎉🎉`);
  log(`   Total Sent: ₦${(state.totalDelivered / 1e9).toFixed(0)} Billion`);
  log("==================================================");
}

main().catch(err => {
  log("❌ Fatal error: " + (err.stack || err));
  process.exit(1);
});
