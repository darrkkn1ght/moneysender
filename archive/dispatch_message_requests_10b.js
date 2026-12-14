import fs from 'node:fs';
import crypto from 'node:crypto';

const ACCOUNTS_FILE = './data/accounts.json';
const STATE_FILE = './message_requests_10b_state.json';
const LOG_FILE = './message_requests_10b.log';

const AMOUNT_B = 10;
const AMOUNT = AMOUNT_B * 1_000_000_000;
const PIN = '4343';
const NOTE = 'Here is your ₦10B gift from @milespete! Enjoy! 💸🎉';
const BASE_COOLDOWN_MS = 23000; // 23 seconds requested by user

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { sent: {}, failed: {} };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendMoney(cookie, targetId, amount, note) {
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
      body: JSON.stringify({ to: targetId, amount, note, pin: PIN })
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function fetchRequests(cookie) {
  try {
    const res = await fetch('https://lagoslife.app/api/messages', {
      headers: {
        'cookie': cookie,
        'accept': 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    if (res.ok) {
      const data = await res.json();
      return (data.threads || []).filter(t => t.req);
    }
  } catch (e) {
    log('Inbox fetch error: ' + e.message);
  }
  return [];
}

async function main() {
  log('========================================================================');
  log('💸 MILESPETE ₦10B MESSAGE REQUESTS AIRDROP ENGINE');
  log(`🎁 Gift Amount: ₦${AMOUNT_B} Billion per recipient`);
  log(`⏱️ Cooldown: ${BASE_COOLDOWN_MS / 1000}s between transfers`);
  log(`📝 Note: "${NOTE}"`);
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const miles = accounts.find(a => a.user === 'milespete' || a.id === 'acc_1');

  if (!miles || !miles.cookie) {
    log('❌ Miles Pete session cookie not found!');
    process.exit(1);
  }

  const cookie = miles.cookie;

  while (true) {
    const state = loadState();
    const reqs = await fetchRequests(cookie);
    const unpaid = reqs.filter(r => !state.sent[r.id]);

    log(`📥 Found ${reqs.length} total message requests (${unpaid.length} waiting for ₦10B payout)`);

    if (unpaid.length === 0) {
      log('💤 All message requests processed! Checking again in 20s for new DMs...');
      await sleep(20000);
      continue;
    }

    for (const user of unpaid) {
      const uid = user.id;
      const username = `@${user.username || 'unknown'}`;
      log(`💸 Dispatching ₦${AMOUNT_B}B to ${username} (${uid})...`);

      let delivered = false;
      while (!delivered) {
        const res = await sendMoney(cookie, uid, AMOUNT, NOTE);

        if (res.ok) {
          log(`   ✅ Successfully sent ₦${AMOUNT_B}B to ${username}! Tx: ${res.data?.id}`);
          state.sent[uid] = {
            at: new Date().toISOString(),
            username: user.username,
            amount: AMOUNT,
            tx: res.data?.id
          };
          saveState(state);
          delivered = true;

          log(`   ⏳ Cooldown: ${BASE_COOLDOWN_MS / 1000}s before next transfer...`);
          await sleep(BASE_COOLDOWN_MS);
        } else {
          const errMsg = res.data?.error || `HTTP ${res.status}`;
          log(`   ⚠️ Notice for ${username}: ${errMsg}`);

          if (errMsg.toLowerCase().includes('wait a minute') || errMsg.toLowerCase().includes('too many') || res.status === 429) {
            log(`   ⏳ Rate limit hit. Pausing 62s...`);
            await sleep(62000);
          } else {
            log(`   ❌ Skipped ${username} due to transfer error: ${errMsg}`);
            state.failed[uid] = {
              at: new Date().toISOString(),
              username: user.username,
              error: errMsg
            };
            saveState(state);
            break;
          }
        }
      }
    }
  }
}

main().catch(e => log('Fatal error: ' + e.message));

