import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./bigballer_1t_state.json";
const LOG_FILE = "./bigballer_1t.log";

const TARGET_ID = "f3e6cd707d3442bc8374";
const TARGET_NAME = "big_baller_1";
const CHUNK = 10_000_000_000; // 10B per tx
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
      totalDelivered: 0,
      target: 1_000_000_000_000,
      senders: {
        princedavid: { sent: 0, target: 500_000_000_000, txCount: 0 },
        rezeeeee: { sent: 0, target: 500_000_000_000, txCount: 0 }
      }
    };
  }
}

let writeLock = Promise.resolve();
function updateState(modifierFn) {
  writeLock = writeLock.then(() => {
    const state = loadState();
    modifierFn(state);
    try {
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
    } catch (err) {
      log(`⚠️ Failed to save state: ${err.message}`);
    }
  });
  return writeLock;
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

async function runSender(username, account) {
  log(`▶️ Worker started for @${username}`);

  while (true) {
    const state = loadState();
    const senderState = state.senders[username];

    if (!senderState) {
      log(`❌ No sender config for @${username}`);
      break;
    }

    if (senderState.sent >= senderState.target) {
      log(`✅ @${username} reached target ₦${(senderState.target / 1e9).toFixed(1)}B! Finished.`);
      break;
    }

    const remaining = senderState.target - senderState.sent;
    const amountToSend = Math.min(CHUNK, remaining);

    const result = await sendTransaction(account.cookie, TARGET_ID, amountToSend);

    if (result.ok) {
      let currentTotal = 0;
      let targetTotal = 1_000_000_000_000;
      let mySent = 0;
      let myTx = 0;

      await updateState(s => {
        s.senders[username].sent += amountToSend;
        s.senders[username].txCount += 1;
        s.totalDelivered += amountToSend;
        mySent = s.senders[username].sent;
        myTx = s.senders[username].txCount;
        currentTotal = s.totalDelivered;
        targetTotal = s.target;
      });

      const totalPct = ((currentTotal / targetTotal) * 100).toFixed(1);
      const senderPct = ((mySent / senderState.target) * 100).toFixed(1);

      log(`💎 [@${username}] Tx #${myTx}: Sent ₦${(amountToSend / 1e9).toFixed(1)}B | Sender: ₦${(mySent / 1e9).toFixed(1)}B / ₦${(senderState.target / 1e9).toFixed(1)}B (${senderPct}%) | Overall: ₦${(currentTotal / 1e9).toFixed(1)}B / ₦${(targetTotal / 1e9).toFixed(1)}B (${totalPct}%)`);

      if (mySent >= senderState.target) {
        log(`🎉 @${username} has finished delivering their ₦${(senderState.target / 1e9).toFixed(1)}B quota!`);
        break;
      }

      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⚠️ [@${username}] Rate limit (429). Backing off 15s...`);
      await sleep(15_000);
    } else if (result.status === 401) {
      log(`🚨 [@${username}] Session expired (401)! Halting this worker.`);
      break;
    } else {
      log(`⚠️ [@${username}] Transfer failed (${result.status}): ${JSON.stringify(result.data || result.error)}. Retrying in 6s...`);
      await sleep(6_000);
    }
  }
}

async function main() {
  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const princedavid = accounts.find(a => a.user === "princedavid");
  const rezeeeee = accounts.find(a => a.user === "rezeeeee");

  if (!princedavid || !princedavid.cookie) {
    log("❌ princedavid account or cookie missing!");
    process.exit(1);
  }
  if (!rezeeeee || !rezeeeee.cookie) {
    log("❌ rezeeeee account or cookie missing!");
    process.exit(1);
  }

  log(`🚀 Starting Dual Pipeline to @${TARGET_NAME} (${TARGET_ID}) for ₦1 Trillion total...`);
  log(`   • @princedavid: Target ₦500B`);
  log(`   • @rezeeeee: Target ₦500B`);

  // Stagger workers by 2 seconds so they don't fire the exact same microsecond
  const p1 = runSender("princedavid", princedavid);
  await sleep(2000);
  const p2 = runSender("rezeeeee", rezeeeee);

  await Promise.all([p1, p2]);

  const finalState = loadState();
  log(`🏁 All workers completed! Total delivered to @${TARGET_NAME}: ₦${(finalState.totalDelivered / 1e9).toFixed(1)}B / ₦${(finalState.target / 1e9).toFixed(1)}B`);
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
