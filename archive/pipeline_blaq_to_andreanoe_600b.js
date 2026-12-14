import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./balances_blaq_to_andreanoe_600b.json";
const LOG_FILE = "./blaq_to_andreanoe_600b.log";

const RECIPIENT_ID = "e9adf1c299d140aa967b";
const RECIPIENT_NAME = "andreanoe";
const BLAQ_ID = "7785cae4f157450490d5";

const TOTAL_TARGET = 600_000_000_000; // 600B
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
      recipientId: RECIPIENT_ID,
      recipientName: RECIPIENT_NAME,
      totalTarget: TOTAL_TARGET,
      totalFedToBlaq: 0,
      totalSentToRecipient: 0,
      feedTxCount: 0,
      sendTxCount: 0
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

async function feedWorker(princedavidCookie) {
  log("▶️ [FEED WORKER] Started (PrinceDavid ➔ BlaqSebastian)...");

  while (true) {
    const state = loadState();
    if (state.totalFedToBlaq >= state.totalTarget) {
      log(`✅ [FEED WORKER] Funding complete! ₦${(state.totalFedToBlaq / 1e9).toFixed(1)}B fed into @blaqsebastian.`);
      break;
    }

    const remainingToFeed = state.totalTarget - state.totalFedToBlaq;
    const amount = Math.min(CHUNK, remainingToFeed);

    const result = await sendTransaction(princedavidCookie, BLAQ_ID, amount);

    if (result.ok) {
      await updateState(s => {
        s.totalFedToBlaq += amount;
        s.feedTxCount += 1;
      });

      const s = loadState();
      log(`📥 [FEED] Princedavid ➔ Blaq: ₦${(amount / 1e9).toFixed(1)}B (Tx #${s.feedTxCount}) | Total Fed: ₦${(s.totalFedToBlaq / 1e9).toFixed(1)}B / ₦${(s.totalTarget / 1e9).toFixed(1)}B`);
      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⚠️ [FEED] Rate limit (429). Backing off 15s...`);
      await sleep(15_000);
    } else if (result.status === 401) {
      log(`🚨 [FEED] Session expired for PrinceDavid!`);
      break;
    } else {
      log(`⚠️ [FEED] Failed (${result.status}): ${JSON.stringify(result.data || result.error)}. Retrying in 6s...`);
      await sleep(6_000);
    }
  }
}

async function sendWorker(blaqCookie) {
  log(`▶️ [OUTBOUND WORKER] Started (BlaqSebastian ➔ @${RECIPIENT_NAME})...`);

  while (true) {
    const state = loadState();
    if (state.totalSentToRecipient >= state.totalTarget) {
      log(`🏆 [OUTBOUND WORKER] 100% Complete! Total ₦${(state.totalSentToRecipient / 1e9).toFixed(1)}B delivered to @${RECIPIENT_NAME}!`);
      break;
    }

    // Wait if blaq hasn't been fed enough yet
    const availableToSpend = state.totalFedToBlaq - state.totalSentToRecipient;
    if (availableToSpend < CHUNK && state.totalFedToBlaq < state.totalTarget) {
      log(`⏳ [OUTBOUND] Waiting for feeder buffer... (Available: ₦${(availableToSpend / 1e9).toFixed(1)}B)`);
      await sleep(5_000);
      continue;
    }

    const remainingToSend = state.totalTarget - state.totalSentToRecipient;
    const amount = Math.min(CHUNK, remainingToSend);

    const result = await sendTransaction(blaqCookie, RECIPIENT_ID, amount);

    if (result.ok) {
      await updateState(s => {
        s.totalSentToRecipient += amount;
        s.sendTxCount += 1;
      });

      const s = loadState();
      const pct = ((s.totalSentToRecipient / s.totalTarget) * 100).toFixed(1);
      log(`💸 [SENT TO @${RECIPIENT_NAME}] ₦${(amount / 1e9).toFixed(1)}B (Tx #${s.sendTxCount}) | Delivered: ₦${(s.totalSentToRecipient / 1e9).toFixed(1)}B / ₦${(s.totalTarget / 1e9).toFixed(1)}B (${pct}%)`);
      await sleep(DELAY_MS);
    } else if (result.status === 429) {
      log(`⚠️ [OUTBOUND] Rate limit (429). Backing off 15s...`);
      await sleep(15_000);
    } else if (result.status === 401) {
      log(`🚨 [OUTBOUND] Session expired for BlaqSebastian!`);
      break;
    } else {
      log(`⚠️ [OUTBOUND] Failed (${result.status}): ${JSON.stringify(result.data || result.error)}. Retrying in 6s...`);
      await sleep(6_000);
    }
  }
}

async function main() {
  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const princedavid = accounts.find(a => a.user === "princedavid");
  const blaq = accounts.find(a => a.user === "blaqsebastian");

  if (!princedavid || !princedavid.cookie) {
    log("❌ princedavid account or cookie missing!");
    process.exit(1);
  }
  if (!blaq || !blaq.cookie) {
    log("❌ blaqsebastian account or cookie missing!");
    process.exit(1);
  }

  log(`🚀 Starting Relay Pipeline: ₦600B from @blaqsebastian to @${RECIPIENT_NAME} (${RECIPIENT_ID})...`);
  log(`   • Feeder: @princedavid ➔ @blaqsebastian`);
  log(`   • Outbound: @blaqsebastian ➔ @${RECIPIENT_NAME}`);

  // Run feeder and outbound concurrently
  await Promise.all([
    feedWorker(princedavid.cookie),
    sendWorker(blaq.cookie)
  ]);

  const finalState = loadState();
  log(`🏁 Relay Pipeline finished! Total Delivered to @${RECIPIENT_NAME}: ₦${(finalState.totalSentToRecipient / 1e9).toFixed(1)}B`);
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
