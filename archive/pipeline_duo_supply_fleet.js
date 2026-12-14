import fs from 'fs';
import path from 'path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');
const LOG_FILE = path.join(__dirname, 'balances_prince_fleet_supply.json');

const SENDERS = ['milespete', 'princedavid'];
const CHUNK_SIZE = 10_000_000_000; // ₦10 Billion per tx
const TURBO_DELAY_MS = 20500;
const RETRY_DELAY_MS = 2500;

// 5 Fleet recruits to supply
const RECRUITS = [
  { user: 'danyeko', name: 'Danny', uid: '0579690997144755a973' },
  { user: 'KURONOX', name: 'KURONOX', uid: 'a62685dc667d402ebc32' },
  { user: 'blaqdiamond', name: 'Sebastian', uid: 'ad90bca228584ee9abb7' },
  { user: 'rezeeeee', name: 'Reze', uid: '820c0b7936564872bb43' },
  { user: 'mr_who', name: 'mr_who', uid: 'd4f4aed94d6e491989cf' }
];

const TARGET_PER_RECRUIT = 200_000_000_000; // 200B per recruit (₦1.000T total across 5 recruits)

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
      const s = JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
      if (!s.senders) {
        s.senders = { milespete: 0, princedavid: s.totalDelivered || 30_000_000_000 };
      }
      return s;
    } catch (e) {}
  }
  const recruitState = {};
  for (const r of RECRUITS) {
    recruitState[r.user] = {
      uid: r.uid,
      name: r.name,
      sent: 0,
      txCount: 0,
      target: TARGET_PER_RECRUIT
    };
  }
  return {
    senders: { milespete: 0, princedavid: 0 },
    totalTarget: RECRUITS.length * TARGET_PER_RECRUIT,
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

// In-flight tracker to avoid both senders targeting the exact same recruit simultaneously
const inFlight = {};
for (const r of RECRUITS) inFlight[r.user] = 0;

function pickNextRecruit() {
  const state = getState();
  const eligible = RECRUITS
    .map(r => {
      const cur = state.recruits[r.user] || { sent: 0, target: TARGET_PER_RECRUIT };
      const committed = cur.sent + inFlight[r.user];
      return { ...r, committed, remaining: cur.target - committed };
    })
    .filter(r => r.remaining >= CHUNK_SIZE);

  if (eligible.length === 0) return null;

  // Prioritize recruit with lowest committed total
  eligible.sort((a, b) => a.committed - b.committed);
  return eligible[0];
}

async function runFeeder(senderKey) {
  log(`⚡ Feeder Worker [@${senderKey}] started.`);

  while (true) {
    const accounts = loadAccounts();
    const senderAcc = accounts.find(a => a.user === senderKey);
    if (!senderAcc || !senderAcc.cookie) {
      log(`❌ [@${senderKey}] Missing credentials. Pausing 10s...`);
      await new Promise(r => setTimeout(r, 10000));
      continue;
    }

    const recruit = pickNextRecruit();
    if (!recruit) {
      log(`🏁 [@${senderKey}] No more recruits requiring funds. All quotas reached!`);
      break;
    }

    inFlight[recruit.user] += CHUNK_SIZE;
    log(`[Feeder @${senderKey}] ➔ Selected @${recruit.user} (${recruit.name}) for ₦10.0B...`);

    let sent = false;
    while (!sent) {
      const res = await sendTransaction(senderAcc.cookie, recruit.uid, CHUNK_SIZE);

      if (res.ok) {
        sent = true;
        inFlight[recruit.user] -= CHUNK_SIZE;

        await updateState(s => {
          s.recruits[recruit.user].sent += CHUNK_SIZE;
          s.recruits[recruit.user].txCount++;
          s.senders[senderKey] = (s.senders[senderKey] || 0) + CHUNK_SIZE;
          s.totalDelivered += CHUNK_SIZE;
        });

        const curState = getState();
        const rState = curState.recruits[recruit.user];
        log(`✅ [@${senderKey} ➔ @${recruit.user}] ₦10.0B delivered! Recruit: ₦${(rState.sent / 1e9).toFixed(1)}B / ₦${(rState.target / 1e9).toFixed(1)}B | Fleet Total: ₦${(curState.totalDelivered / 1e9).toFixed(1)}B`);

        // Auto-claim for recipient
        const targetAcc = accounts.find(a => a.user === recruit.user);
        if (targetAcc && targetAcc.cookie) {
          setTimeout(async () => {
            const claimRes = await claimPending(targetAcc.cookie);
            if (claimRes.ok) {
              const bal = await checkAccountMoney(targetAcc.cookie);
              log(`   📥 [@${recruit.user} Auto-Claimed] Balance: ₦${bal.toLocaleString()}`);
            }
          }, 2500);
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
  log(`⚔️ DUO FLEET SUPPLY ENGINE: @milespete + @princedavid`);
  log(`   Senders: @milespete (₦63.6T) & @princedavid (₦24.5T)`);
  log(`   Recruits (5x): ${RECRUITS.map(r => '@' + r.user).join(', ')}`);
  log(`   Total Target: ₦1.000T (₦200.0B each recruit)`);
  log(`   Dual Pipeline: ~20B delivered every ~20s concurrently!`);
  log(`================================================================`);

  await Promise.all(SENDERS.map(s => runFeeder(s)));

  log(`\n🎉 DUO FLEET SUPPLY FULLY DELIVERED! ALL 5 RECRUITS LOADED!`);
}

main().catch(err => {
  console.error("Fatal Error:", err);
});
