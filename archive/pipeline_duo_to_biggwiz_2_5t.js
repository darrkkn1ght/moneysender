import fs from 'fs';
import path from 'path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');
const STATE_FILE = path.join(__dirname, 'balances_duo_biggwiz_2_5t.json');
const LOG_FILE = path.join(__dirname, 'duo_biggwiz_2_5t.log');

const TARGET_ID = '4471447e23ff471a8d28';
const TARGET_NAME = 'BiggWiz_'; // Only1wiz
const TOTAL_TARGET = 2_500_000_000_000; // 2.5 Trillion

const ALLOCATIONS = {
  milespete:   1_300_000_000_000, // 13 txs (1 already sent = 12 left)
  princedavid: 1_200_000_000_000  // 12 txs
};

const CHUNK = 100_000_000_000; // ₦100 Billion per tx (New Limit!)
const TURBO_DELAY_MS = 20500;
const RAPID_RETRY_MS = 2500;

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadAccounts() {
  const raw = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const byUser = {};
  for (const acc of raw) {
    if (acc.user) byUser[acc.user.toLowerCase()] = acc;
  }
  return byUser;
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {
      targetId: TARGET_ID,
      targetUsername: TARGET_NAME,
      totalTarget: TOTAL_TARGET,
      totalDelivered: 100_000_000_000, // First 100B already landed
      remaining: 2_400_000_000_000,
      senders: {
        milespete:   { target: ALLOCATIONS.milespete,   sent: 100_000_000_000, txCount: 1, remaining: 1_200_000_000_000 },
        princedavid: { target: ALLOCATIONS.princedavid, sent: 0,               txCount: 0, remaining: 1_200_000_000_000 }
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
    const resp = await fetch('https://lagoslife.app/api/send', {
      method: 'POST',
      headers: {
        'cookie': cookie,
        'content-type': 'application/json',
        'accept': 'application/json',
        'idempotency-key': idempotencyKey,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ to: targetId, amount })
    });

    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function runSender(senderKey) {
  const targetAlloc = ALLOCATIONS[senderKey];
  log(`🚀 Starting Duo Leg [@${senderKey}] ➔ @${TARGET_NAME} (Target: ₦${(targetAlloc / 1e9).toFixed(0)}B)...`);

  while (true) {
    const state = loadState();
    const senderData = state.senders[senderKey];

    if (!senderData || senderData.sent >= senderData.target || senderData.remaining <= 0) {
      log(`🏆 [@${senderKey}] Finished allocated ₦${(senderData.sent / 1e9).toFixed(0)}B!`);
      break;
    }

    const currentTxNumber = senderData.txCount + 1;
    const totalLegTxs = Math.ceil(senderData.target / CHUNK);
    const amountToSend = Math.min(CHUNK, senderData.remaining);

    const accounts = loadAccounts();
    const acc = accounts[senderKey.toLowerCase()];
    if (!acc || !acc.cookie) {
      log(`❌ [@${senderKey}] Missing credentials. Waiting 10s...`);
      await sleep(10000);
      continue;
    }

    log(`[${senderKey} #${currentTxNumber}/${totalLegTxs}] Sending ₦${(amountToSend / 1e9).toFixed(0)}B chunk to @${TARGET_NAME}...`);
    const res = await sendTransaction(acc.cookie, TARGET_ID, amountToSend);

    if (res.ok) {
      await updateState(s => {
        const curSender = s.senders[senderKey];
        curSender.sent += amountToSend;
        curSender.txCount += 1;
        curSender.remaining -= amountToSend;

        s.totalDelivered += amountToSend;
        s.remaining -= amountToSend;
      });

      const updatedState = loadState();
      const progressPct = ((updatedState.totalDelivered / updatedState.totalTarget) * 100).toFixed(1);
      log(`✅ [@${senderKey} #${currentTxNumber}] ₦${(amountToSend / 1e9).toFixed(0)}B delivered! Total: ₦${(updatedState.totalDelivered / 1e9).toFixed(0)}B / ₦${(updatedState.totalTarget / 1e9).toFixed(0)}B (${progressPct}%)`);

      log(`⏳ [@${senderKey}] Turbo cooldown ${TURBO_DELAY_MS / 1000}s...`);
      await sleep(TURBO_DELAY_MS);
    } else if (res.status === 429) {
      log(`⏳ [@${senderKey}] Rate limit (429) hit. Rapid re-check in ${RAPID_RETRY_MS / 1000}s...`);
      await sleep(RAPID_RETRY_MS);
    } else {
      log(`⚠️ [@${senderKey}] Send failed (${res.status}): ${JSON.stringify(res.data || res.error)}. Retrying in 5s...`);
      await sleep(5000);
    }
  }
}

async function main() {
  log(`================================================================`);
  log(`💥 DUO 2.5 TRILLION HIGH-POWER STRIKE (100B LIMIT TEST)`);
  log(`   Target: @${TARGET_NAME} (${TARGET_ID})`);
  log(`   Total Target: ₦${(TOTAL_TARGET / 1e9).toFixed(0)}B (₦2.500 Trillion)`);
  log(`   Chunk Size: ₦${(CHUNK / 1e9).toFixed(0)}B PER TX!`);
  log(`   Senders: @milespete (₦1.3T) + @princedavid (₦1.2T)`);
  log(`   Throughput: ~₦200B delivered every ~20 seconds!`);
  log(`================================================================`);

  // Initialize state file
  const initialState = loadState();
  fs.writeFileSync(STATE_FILE, JSON.stringify(initialState, null, 2));

  // Run both titans concurrently
  await Promise.all(['milespete', 'princedavid'].map(s => runSender(s)));

  log(`\n🎉 DUO 2.5 TRILLION STRIKE COMPLETED! Full ₦2.500T delivered to @${TARGET_NAME}!`);
}

main().catch(err => {
  console.error("Fatal Error:", err);
});
