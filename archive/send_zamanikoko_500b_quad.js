import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./zamanikoko_500b_state.json";
const LOG_FILE = "./zamanikoko_500b.log";

const TARGET_ID = "d77c9642f6704f7ab60a";
const TARGET_NAME = "zamanikoko";
const TOTAL_TARGET = 500_000_000_000; // 500 Billion
const CHUNK = 10_000_000_000;         // 10 Billion per tx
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
      targetId: TARGET_ID,
      targetUsername: TARGET_NAME,
      totalDelivered: 0,
      target: TOTAL_TARGET,
      senders: {
        kvngdre: { sent: 0, target: 130_000_000_000, txCount: 0 },
        princedavid: { sent: 0, target: 130_000_000_000, txCount: 0 },
        rezeeeee: { sent: 0, target: 120_000_000_000, txCount: 0 },
        milespete: { sent: 0, target: 120_000_000_000, txCount: 0 }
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
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function runSenderPipeline(senderKey, accountData, pin = null) {
  const state = loadState();
  const senderConf = state.senders[senderKey];
  if (!senderConf) {
    log(`❌ Config missing for sender: ${senderKey}`);
    return;
  }

  log(`🏁 [${senderKey.toUpperCase()}] Pipeline started. Current: ₦${(senderConf.sent / 1e9).toFixed(1)}B / ₦${(senderConf.target / 1e9).toFixed(1)}B`);

  while (true) {
    const freshState = loadState();
    const conf = freshState.senders[senderKey];

    if (conf.sent >= conf.target || freshState.totalDelivered >= freshState.target) {
      log(`🎯 [${senderKey.toUpperCase()}] Finished! Sent ₦${(conf.sent / 1e9).toFixed(1)}B.`);
      break;
    }

    const remainingForSender = conf.target - conf.sent;
    const globalRemaining = freshState.target - freshState.totalDelivered;
    const amountToSend = Math.min(CHUNK, remainingForSender, globalRemaining);

    if (amountToSend <= 0) break;

    const result = await sendTransaction(accountData.cookie, TARGET_ID, amountToSend, pin);

    if (result.ok) {
      const s = loadState();
      s.senders[senderKey].sent += amountToSend;
      s.senders[senderKey].txCount += 1;
      s.totalDelivered += amountToSend;
      saveState(s);

      const pct = ((s.totalDelivered / s.target) * 100).toFixed(1);
      log(`✅ [${senderKey.toUpperCase()}] Sent ₦${(amountToSend / 1e9).toFixed(1)}B (Tx #${s.senders[senderKey].txCount}). Total Delivered: ₦${(s.totalDelivered / 1e9).toFixed(1)}B / ₦${(s.target / 1e9).toFixed(1)}B (${pct}%)`);

      if (s.totalDelivered >= s.target || s.senders[senderKey].sent >= s.senders[senderKey].target) {
        log(`🏆 [${senderKey.toUpperCase()}] Goal achieved!`);
        break;
      }

      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⚠️ [${senderKey.toUpperCase()}] Rate limited (429). Retrying in 15s...`);
      await sleep(15_000);
    } else if (result.status === 401) {
      log(`🚨 [${senderKey.toUpperCase()}] Session expired (401)! Halting pipeline.`);
      break;
    } else {
      log(`⚠️ [${senderKey.toUpperCase()}] Failed (Status ${result.status}): ${JSON.stringify(result.data || result.error)}. Retrying in 6s...`);
      await sleep(RETRY_DELAY_MS);
    }
  }
}

async function main() {
  fs.writeFileSync(LOG_FILE, `=== QUAD BULK TRANSFER TO @${TARGET_NAME} (₦500B) ===\n`);
  log(`🚀 Initializing Parallel Quad Pipeline for @${TARGET_NAME} (${TARGET_ID})...`);

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const dre = accounts.find(a => a.user === "Kvngdre");
  const prince = accounts.find(a => a.user === "princedavid");
  const reze = accounts.find(a => a.user === "rezeeeee");
  const miles = accounts.find(a => a.user === "milespete");

  if (!dre || !prince || !reze || !miles) {
    log("❌ Required accounts not found in accounts.json!");
    process.exit(1);
  }

  log(`👥 Sender Fleet:`);
  log(`  - Kvngdre: ₦130 Billion target (no PIN)`);
  log(`  - PrinceDavid: ₦130 Billion target (no PIN)`);
  log(`  - Reze: ₦120 Billion target (no PIN)`);
  log(`  - Miles Peter: ₦120 Billion target (PIN: 4343)`);
  log(`  - GRAND TOTAL: ₦500 Billion`);

  // Launch all 4 pipelines in parallel!
  await Promise.all([
    runSenderPipeline("kvngdre", dre),
    runSenderPipeline("princedavid", prince),
    runSenderPipeline("rezeeeee", reze),
    runSenderPipeline("milespete", miles, MILES_PIN)
  ]);

  const finalState = loadState();
  log(`\n🎉 ALL PIPELINES COMPLETED!`);
  log(`💰 Total Delivered to @${TARGET_NAME}: ₦${(finalState.totalDelivered / 1e9).toFixed(1)} Billion`);
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
