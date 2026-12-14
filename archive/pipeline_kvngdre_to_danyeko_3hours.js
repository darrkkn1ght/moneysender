import fs from 'fs';
import path from 'path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');
const STATE_FILE = path.join(__dirname, 'balances_kvngdre_to_danyeko_3hours.json');
const LOG_FILE = path.join(__dirname, 'kvngdre_to_danyeko_3hours.log');

const SENDER_USER = 'kvngdre';
const RECIPIENT_USER = 'danyeko';
const RECIPIENT_UID = '0579690997144755a973';

const CHUNK_SIZE = 100_000_000_000; // ₦100 Billion per tx (New Limit!)
const DURATION_MS = 3 * 60 * 60 * 1000; // 3 Hours continuous pipeline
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
    const startTime = Date.now();
    return {
      sender: SENDER_USER,
      recipient: RECIPIENT_USER,
      recipientUid: RECIPIENT_UID,
      startTime,
      endTime: startTime + DURATION_MS,
      totalDelivered: 0,
      txCount: 0,
      status: 'RUNNING'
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

async function claimPending(cookie) {
  try {
    const res = await fetch('https://lagoslife.app/api/family', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'cookie': cookie,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ action: 'claim' })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function checkAccountMoney(cookie) {
  try {
    const res = await fetch('https://lagoslife.app/api/save', {
      headers: { 'cookie': cookie, 'user-agent': 'Mozilla/5.0' }
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      return Number(data.game?.money || 0);
    }
  } catch (e) {}
  return 0;
}

async function main() {
  log(`================================================================`);
  log(`👑 MASTER VAULT ➔ LIEUTENANT 3-HOUR FEED PIPELINE`);
  log(`   Sender: @${SENDER_USER} (Kvngdre Master Cold Vault)`);
  log(`   Recipient: @${RECIPIENT_USER} (Danyeko Front Lieutenant)`);
  log(`   Chunk Size: ₦${(CHUNK_SIZE / 1e9).toFixed(0)}B PER TRANSACTION`);
  log(`   Duration: 3 Hours (Continuous Loop)`);
  log(`   Expected Throughput: ~₦45 - 50 Trillion`);
  log(`================================================================`);

  let state = loadState();
  if (state.status === 'COMPLETED' || state.status === 'STOPPED') {
    state.startTime = Date.now();
    state.endTime = Date.now() + DURATION_MS;
    state.status = 'RUNNING';
  }
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));

  while (Date.now() < state.endTime) {
    const remainingMs = state.endTime - Date.now();
    const remainingMin = (remainingMs / 60000).toFixed(1);

    const accounts = loadAccounts();
    const dre = accounts[SENDER_USER];
    const dan = accounts[RECIPIENT_USER];

    if (!dre || !dre.cookie) {
      log(`❌ [@${SENDER_USER}] Missing credentials. Pausing 10s...`);
      await sleep(10000);
      continue;
    }

    const currentTx = state.txCount + 1;
    log(`[#${currentTx} | ${remainingMin}m remaining] Firing ₦100B from @${SENDER_USER} ➔ @${RECIPIENT_USER}...`);

    let sent = false;
    while (!sent && Date.now() < state.endTime) {
      const res = await sendTransaction(dre.cookie, RECIPIENT_UID, CHUNK_SIZE);

      if (res.ok) {
        sent = true;
        await updateState(s => {
          s.totalDelivered += CHUNK_SIZE;
          s.txCount += 1;
        });

        state = loadState();
        log(`✅ [Tx #${state.txCount}] ₦100B landed! Total Transferred to @${RECIPIENT_USER}: ₦${(state.totalDelivered / 1e12).toFixed(3)}T`);

        // Trigger background claim for Danyeko
        if (dan && dan.cookie) {
          setTimeout(async () => {
            const claimRes = await claimPending(dan.cookie);
            if (claimRes.ok) {
              const bal = await checkAccountMoney(dan.cookie);
              log(`   📥 [@${RECIPIENT_USER} Auto-Claimed] Liquid Balance: ₦${bal.toLocaleString()}`);
            }
          }, 2500);
        }

        log(`⏳ Turbo cooldown ${TURBO_DELAY_MS / 1000}s...`);
        await sleep(TURBO_DELAY_MS);
      } else if (res.status === 429) {
        log(`⏳ [@${SENDER_USER}] Rate limit (429) hit. Rapid re-check in ${RAPID_RETRY_MS / 1000}s...`);
        await sleep(RAPID_RETRY_MS);
      } else {
        log(`⚠️ Send failed (${res.status}): ${JSON.stringify(res.data || res.error)}. Retrying in 5s...`);
        await sleep(5000);
      }
    }
  }

  await updateState(s => {
    s.status = 'COMPLETED';
    s.completedAt = Date.now();
  });

  const finalState = loadState();
  log(`\n🎉 3-HOUR FEED PIPELINE COMPLETED!`);
  log(`   Total Txs: ${finalState.txCount}`);
  log(`   Total Delivered: ₦${(finalState.totalDelivered / 1e12).toFixed(3)} Trillion to @${RECIPIENT_USER}!`);
}

main().catch(err => {
  console.error("Fatal Error:", err);
});
