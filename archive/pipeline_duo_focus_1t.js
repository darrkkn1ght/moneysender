import fs from 'fs';
import path from 'path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');
const LOG_FILE = path.join(__dirname, 'balances_duo_focus_1t.json');

const SENDERS = ['milespete', 'princedavid'];
const CHUNK_SIZE = 10_000_000_000; // ₦10 Billion per tx
const TURBO_DELAY_MS = 20500;
const RETRY_DELAY_MS = 2500;
const FOCUS_TARGET = 1_000_000_000_000; // ₦1.000 Trillion per account

// Order of focus: 1 by 1 to ₦1.000T
const FOCUS_QUEUE = [
  { user: 'danyeko', name: 'Danny', uid: '0579690997144755a973' },
  { user: 'rezeeeee', name: 'Reze', uid: '820c0b7936564872bb43' },
  { user: 'mr_who', name: 'mr_who', uid: 'd4f4aed94d6e491989cf' },
  { user: 'blaqdiamond', name: 'Sebastian', uid: 'ad90bca228584ee9abb7' },
  { user: 'KURONOX', name: 'KURONOX', uid: 'a62685dc667d402ebc32' }
];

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

let stateLock = Promise.resolve();
function getState() {
  if (fs.existsSync(LOG_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
    } catch (e) {}
  }
  const recruitState = {};
  for (const r of FOCUS_QUEUE) {
    recruitState[r.user] = {
      uid: r.uid,
      name: r.name,
      sent: 0,
      txCount: 0,
      target: FOCUS_TARGET,
      completed: false
    };
  }
  return {
    currentFocusIndex: 0,
    senders: { milespete: 0, princedavid: 0 },
    totalDelivered: 0,
    recruits: recruitState
  };
}

function updateState(fn) {
  stateLock = stateLock.then(() => {
    const s = getState();
    fn(s);
    fs.writeFileSync(LOG_FILE, JSON.stringify(s, null, 2), 'utf8');
  });
  return stateLock;
}

// In-flight tracking to avoid overshooting
let inFlight = 0;

function getCurrentFocusTarget() {
  const state = getState();
  for (let i = state.currentFocusIndex; i < FOCUS_QUEUE.length; i++) {
    const r = FOCUS_QUEUE[i];
    const cur = state.recruits[r.user];
    if (cur.sent + inFlight < cur.target) {
      if (state.currentFocusIndex !== i) {
        state.currentFocusIndex = i;
        fs.writeFileSync(LOG_FILE, JSON.stringify(state, null, 2), 'utf8');
      }
      return r;
    } else if (cur.sent >= cur.target && !cur.completed) {
      cur.completed = true;
      fs.writeFileSync(LOG_FILE, JSON.stringify(state, null, 2), 'utf8');
    }
  }
  return null;
}

async function runFeeder(senderKey) {
  log(`⚡ Feeder Worker [@${senderKey}] ready for 1T Focus Strike.`);

  while (true) {
    const accounts = loadAccounts();
    const senderAcc = accounts.find(a => a.user === senderKey);
    if (!senderAcc || !senderAcc.cookie) {
      log(`❌ [@${senderKey}] Missing credentials. Pausing 10s...`);
      await new Promise(r => setTimeout(r, 10000));
      continue;
    }

    const target = getCurrentFocusTarget();
    if (!target) {
      log(`🏆 [@${senderKey}] All accounts in the Focus Queue have reached ₦1.000T!`);
      break;
    }

    inFlight += CHUNK_SIZE;
    log(`🎯 [@${senderKey}] Firing ₦10.0B ➔ @${target.user} (${target.name}) [Progress: Loading to ₦1.000T]...`);

    let sent = false;
    while (!sent) {
      const res = await sendTransaction(senderAcc.cookie, target.uid, CHUNK_SIZE);

      if (res.ok) {
        sent = true;
        inFlight = Math.max(0, inFlight - CHUNK_SIZE);

        await updateState(s => {
          const rec = s.recruits[target.user];
          rec.sent += CHUNK_SIZE;
          rec.txCount++;
          s.senders[senderKey] = (s.senders[senderKey] || 0) + CHUNK_SIZE;
          s.totalDelivered += CHUNK_SIZE;
          if (rec.sent >= rec.target) {
            rec.completed = true;
          }
        });

        const curState = getState();
        const rState = curState.recruits[target.user];
        const pct = ((rState.sent / rState.target) * 100).toFixed(1);
        log(`✅ [@${senderKey} ➔ @${target.user}] ₦10.0B landed! Focus Progress: ₦${(rState.sent / 1e9).toFixed(1)}B / ₦${(rState.target / 1e9).toFixed(1)}B (${pct}%)`);

        if (rState.completed) {
          log(`👑👑👑 CONGRATULATIONS! @${target.user} has reached a FULL ₦1.000 TRILLION! 👑👑👑`);
        }

        // Auto-claim for recipient
        const targetAcc = accounts.find(a => a.user === target.user);
        if (targetAcc && targetAcc.cookie) {
          setTimeout(async () => {
            const claimRes = await claimPending(targetAcc.cookie);
            if (claimRes.ok) {
              const bal = await checkAccountMoney(targetAcc.cookie);
              log(`   📥 [@${target.user} Auto-Claimed] Liquid Balance: ₦${bal.toLocaleString()}`);
            }
          }, 2000);
        }

        log(`⏳ [@${senderKey}] Turbo cooldown ${TURBO_DELAY_MS / 1000}s...`);
        await new Promise(r => setTimeout(r, TURBO_DELAY_MS));
      } else if (res.status === 429) {
        log(`⏳ [@${senderKey}] Rate limit (429). Retrying in ${RETRY_DELAY_MS / 1000}s...`);
        await new Promise(r => setTimeout(r, RETRY_DELAY_MS));
      } else {
        log(`⚠️ [@${senderKey}] Send failed (${res.status}): ${JSON.stringify(res.data || res.error)}. Retrying in 5s...`);
        await new Promise(r => setTimeout(r, 5000));
      }
    }
  }
}

async function main() {
  log(`================================================================`);
  log(`🎯 DUO 1-TRILLION FOCUS PIPELINE`);
  log(`   Senders (2x Concurrent): @milespete & @princedavid`);
  log(`   Current Primary Focus: @${FOCUS_QUEUE[0].user} (${FOCUS_QUEUE[0].name})`);
  log(`   Target: ₦1.000 TRILLION per account sequentially`);
  log(`   Throughput: ~₦20.0B delivered every ~20 seconds`);
  log(`   Queue Order: ${FOCUS_QUEUE.map(q => '@' + q.user).join(' ➔ ')}`);
  log(`================================================================`);

  await Promise.all(SENDERS.map(s => runFeeder(s)));

  log(`\n🎉 ENTIRE FOCUS PIPELINE COMPLETE! ALL ACCOUNTS ARE 1T POWERHOUSES!`);
}

main().catch(err => {
  console.error("Fatal Error:", err);
});
