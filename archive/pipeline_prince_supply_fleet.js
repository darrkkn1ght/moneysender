import fs from 'fs';
import path from 'path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');
const LOG_FILE = path.join(__dirname, 'balances_prince_fleet_supply.json');

const SENDER_KEY = 'princedavid';
const CHUNK_SIZE = 10_000_000_000; // ₦10 Billion per tx
const TURBO_DELAY_MS = 20500;
const RETRY_DELAY_MS = 2500;

// Fleet recruits to supply in round-robin order
const RECRUITS = [
  { user: 'danyeko', name: 'Danny', uid: '0579690997144755a973' },
  { user: 'KURONOX', name: 'KURONOX', uid: 'a62685dc667d402ebc32' },
  { user: 'blaqdiamond', name: 'Sebastian', uid: 'ad90bca228584ee9abb7' },
  { user: 'rezeeeee', name: 'Reze', uid: '820c0b7936564872bb43' },
  { user: 'mr_who', name: 'mr_who', uid: 'd4f4aed94d6e491989cf' }
];

// Target: 20 rounds = 20 txs per recruit = ₦200.0B each (₦1.000T total across 5 recruits)
const ROUNDS_TARGET = 20;

function log(msg) {
  const ts = new Date().toLocaleTimeString();
  console.log(`[${ts}] ${msg}`);
}

function loadAccounts() {
  return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
}

async function sendTransaction(cookie, recipientId, amount) {
  const idempotencyKey = crypto.randomUUID();
  const url = 'https://lagoslife.app/api/send';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'cookie': cookie,
        'accept': 'application/json',
        'idempotency-key': idempotencyKey,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({
        to: recipientId,
        amount: amount
      })
    });

    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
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
    const res = await fetch('https://lagoslife.app/save', {
      headers: { 'cookie': cookie, 'user-agent': 'Mozilla/5.0' }
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      return Number(data.game?.money || 0);
    }
  } catch (e) {}
  return 0;
}

function saveState(state) {
  fs.writeFileSync(LOG_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function loadState() {
  if (fs.existsSync(LOG_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
    } catch (e) {}
  }
  const recruitState = {};
  for (const r of RECRUITS) {
    recruitState[r.user] = {
      uid: r.uid,
      name: r.name,
      sent: 0,
      txCount: 0,
      target: ROUNDS_TARGET * CHUNK_SIZE
    };
  }
  return {
    sender: SENDER_KEY,
    totalTarget: RECRUITS.length * ROUNDS_TARGET * CHUNK_SIZE,
    totalDelivered: 0,
    currentRound: 1,
    recruits: recruitState
  };
}

async function main() {
  log(`================================================================`);
  log(`👑 PRINCEDAVID FLEET SUPPLY ENGINE INITIALIZED`);
  log(`   Sender: @princedavid`);
  log(`   Recruits (5x): ${RECRUITS.map(r => '@' + r.user).join(', ')}`);
  log(`   Per Tx: ₦10.0B | Target: ${ROUNDS_TARGET} rounds (${ROUNDS_TARGET * 10}B per account = ₦1.000T total)`);
  log(`================================================================`);

  const accounts = loadAccounts();
  const prince = accounts.find(a => a.user === SENDER_KEY);
  if (!prince || !prince.cookie) {
    log(`❌ Fatal: PrinceDavid cookie not found!`);
    process.exit(1);
  }

  // Map cookies for recruits to auto-claim
  const recruitCookies = {};
  for (const r of RECRUITS) {
    const acc = accounts.find(a => a.user === r.user);
    if (acc && acc.cookie) {
      recruitCookies[r.user] = acc.cookie;
    }
  }

  const state = loadState();

  while (state.totalDelivered < state.totalTarget) {
    for (const recruit of RECRUITS) {
      const rState = state.recruits[recruit.user];
      if (rState.sent >= rState.target) {
        continue;
      }

      log(`▶️ Preparing transfer to @${recruit.user} (${recruit.name}) [Round ${rState.txCount + 1}/${ROUNDS_TARGET}]...`);

      let success = false;
      while (!success) {
        const res = await sendTransaction(prince.cookie, recruit.uid, CHUNK_SIZE);

        if (res.ok) {
          rState.sent += CHUNK_SIZE;
          rState.txCount++;
          state.totalDelivered += CHUNK_SIZE;
          success = true;

          log(`✅ [Tx #${rState.txCount}] ₦10.0B delivered to @${recruit.user}! Total recruit: ₦${(rState.sent / 1e9).toFixed(1)}B | Fleet Total: ₦${(state.totalDelivered / 1e9).toFixed(1)}B`);

          // Auto-claim for recipient
          if (recruitCookies[recruit.user]) {
            setTimeout(async () => {
              const claimRes = await claimPending(recruitCookies[recruit.user]);
              if (claimRes.ok) {
                const bal = await checkAccountMoney(recruitCookies[recruit.user]);
                log(`   📥 [@${recruit.user} Auto-Claimed] Liquid Balance: ₦${bal.toLocaleString()}`);
              }
            }, 3000);
          }

          saveState(state);

          log(`⏳ Turbo cooldown ${TURBO_DELAY_MS / 1000}s...`);
          await new Promise(r => setTimeout(r, TURBO_DELAY_MS));
        } else if (res.status === 429) {
          log(`⏳ [@princedavid] Rate limit (429) hit. Rapid re-check in ${RETRY_DELAY_MS / 1000}s...`);
          await new Promise(r => setTimeout(r, RETRY_DELAY_MS));
        } else {
          log(`⚠️ Send failed (${res.status}): ${JSON.stringify(res.data || res.error)}. Retrying in 5s...`);
          await new Promise(r => setTimeout(r, 5000));
        }
      }
    }
  }

  log(`\n🎉 ALL 5 FLEET RECRUITS FULLY LOADED! Total Distributed: ₦${(state.totalDelivered / 1e9).toFixed(1)}B!`);
}

main().catch(err => {
  console.error("Fatal Error:", err);
});
