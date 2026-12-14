import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./balances_prince_to_tera_1t.json";
const LOG_FILE = "./prince_to_tera_1t.log";

const TARGET_ID = "2bf24eb411ab44c9a3be";
const TARGET_NAME = "Tera_d_Trillionare";
const TOTAL_TARGET = 1_000_000_000_000; // 1 Trillion
const CHUNK = 10_000_000_000;          // 10B per tx
const DELAY_MS = 25_000;               // 25.0 seconds as requested!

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
    const raw = fs.readFileSync(STATE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed.senders) {
      parsed.senders = {
        princedavid: { sent: parsed.totalDelivered || 310_000_000_000, txCount: parsed.txCount || 31 },
        rezeeeee: { sent: 0, txCount: 0 }
      };
    }
    return parsed;
  } catch {
    return {
      targetId: TARGET_ID,
      targetUsername: TARGET_NAME,
      totalTarget: TOTAL_TARGET,
      totalDelivered: 310_000_000_000,
      txCount: 31,
      remaining: 690_000_000_000,
      senders: {
        princedavid: { sent: 310_000_000_000, txCount: 31 },
        rezeeeee: { sent: 0, txCount: 0 }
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
  log(`▶️ Dual Worker started for @${username}`);

  while (true) {
    const state = loadState();

    if (state.totalDelivered >= state.totalTarget || state.remaining <= 0) {
      log(`🏆 1 Trillion Goal fully reached for @${TARGET_NAME}! @${username} stopping.`);
      break;
    }

    const amountToSend = Math.min(CHUNK, state.remaining);
    const result = await sendTransaction(account.cookie, TARGET_ID, amountToSend);

    if (result.ok) {
      let currentTotal = 0;
      let targetTotal = TOTAL_TARGET;
      let mySent = 0;
      let myTx = 0;

      await updateState(s => {
        if (!s.senders[username]) s.senders[username] = { sent: 0, txCount: 0 };
        s.senders[username].sent += amountToSend;
        s.senders[username].txCount += 1;
        s.totalDelivered += amountToSend;
        s.remaining = Math.max(0, s.totalTarget - s.totalDelivered);
        s.txCount += 1;
        s.lastTx = result.data?.id || null;

        mySent = s.senders[username].sent;
        myTx = s.senders[username].txCount;
        currentTotal = s.totalDelivered;
        targetTotal = s.totalTarget;
      });

      const totalPct = ((currentTotal / targetTotal) * 100).toFixed(1);
      log(`⚡ [@${username} ➔ @${TARGET_NAME}] Tx #${myTx}: Sent ₦${(amountToSend / 1e9).toFixed(1)}B | Sender Total: ₦${(mySent / 1e9).toFixed(1)}B | Grand Total: ₦${(currentTotal / 1e9).toFixed(1)}B / ₦${(targetTotal / 1e9).toFixed(1)}B (${totalPct}%) | Remaining: ₦${((targetTotal - currentTotal) / 1e9).toFixed(1)}B`);

      if (currentTotal >= targetTotal) {
        log(`🎉 ₦1 Trillion delivery to @${TARGET_NAME} is 100% COMPLETE!`);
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

  const state = loadState();
  log(`🚀 Starting Turbo Dual Pipeline: @princedavid + @rezeeeee ➔ @${TARGET_NAME} (${TARGET_ID})...`);
  log(`   • Delay: 25.0s per account`);
  log(`   • Already delivered: ₦${(state.totalDelivered / 1e9).toFixed(1)}B / ₦${(state.totalTarget / 1e9).toFixed(1)}B`);
  log(`   • Remaining to send: ₦${(state.remaining / 1e9).toFixed(1)}B`);

  // Stagger workers by 3 seconds
  const p1 = runSender("princedavid", princedavid);
  await sleep(3000);
  const p2 = runSender("rezeeeee", rezeeeee);

  await Promise.all([p1, p2]);

  const finalState = loadState();
  log(`🏁 Turbo Dual Pipeline finished! Total Delivered to @${TARGET_NAME}: ₦${(finalState.totalDelivered / 1e9).toFixed(1)}B`);
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
