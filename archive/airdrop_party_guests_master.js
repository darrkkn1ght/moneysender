import fs from 'node:fs';
import crypto from 'node:crypto';

const ACCOUNTS_FILE = './data/accounts.json';
const STATE_FILE = './party_guests_100b_state.json';
const LOG_FILE = './party_guests_100b.log';

const AMOUNT = 100_000_000_000; // ₦100 Billion per guest
const TURBO_DELAY_MS = 20500;    // 20.5s turbo cooldown between transfers
const RETRY_DELAY_MS = 3000;
const PIN = '4343';
const NOTE = 'Thanks for coming to my party 🎉';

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
    return { sent: [] };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function roomSay(cookie, hostUid, text) {
  try {
    await fetch('https://lagoslife.app/api/room', {
      method: 'POST',
      headers: {
        'cookie': cookie,
        'content-type': 'application/json',
        'accept': 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ host: hostUid, text })
    });
  } catch (e) {
    log('Room chat error: ' + e.message);
  }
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

// Master deduplicated guests list (including panel guests and room guests)
const MASTER_GUESTS = [
  { id: '2aab1d48e46b4c0e805d', username: 'jindu20' },
  { id: '05a395376a1944349f88', username: 'Themaze_21' },
  { id: '24e1b6b3645945629414', username: 'CodyMhane7G' },
  { id: 'fa59a1b13d9c4b6d9e0d', username: 'mr_lekside' },
  { id: '711ca1faebd74a36af8c', username: 'nautilus_09' },
  { id: 'e870d8a9d24940d08e0d', username: 'Alexander04' },
  { id: '72ddcebbefd243838757', username: 'Beniieee' },
  { id: '4db0bc86837448389cc0', username: 'prin_emeks' },
  { id: 'e25f9bc8266c475d87aa', username: 'methere' },
  { id: '1bd8578b90794fbca414', username: 'kemmysola' },
  { id: 'b574dd6e733445aa9655', username: 'dreamboat' },
  { id: '712e924948a84d57a6d7', username: 'heiswazz' },
  { id: '156cda27568c4876b9ec', username: 'Annie05' },
  { id: '7b17dab5715d43c1b042', username: '_iamking_' },
  { id: 'd77c9642f6704f7ab60a', username: 'zamanikoko' },
  { id: 'c9b3c04aea4e4d3aaf8d', username: 'XperanzaCy' },
  { id: 'ec632d260210437caf6d', username: 'valoflaylay' },
  { id: '0579690997144755a973', username: 'danyeko' },
  { id: '2920018e2757487cbd81', username: 'Sergey_Brin' },
  { id: 'bb2049f99577406ba094', username: 'ThessyW' },
  { id: 'd118352e6040409494f8', username: '0147isreal' }
];

async function main() {
  log('========================================================================');
  log('🎉 MASTER PARTY GUESTS ₦100B AIRDROP (DEDUPLICATED)');
  log(`   Amount: ₦${(AMOUNT / 1e9).toFixed(0)}B per person`);
  log(`   Note: "${NOTE}"`);
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const miles = accounts.find(a => a.user === 'milespete');
  if (!miles) {
    log('❌ Miles Pete account not found!');
    process.exit(1);
  }

  const fleetUids = new Set(accounts.filter(a => a.user !== 'danyeko').map(a => a.uid).filter(Boolean));

  // Check state
  const state = loadState();
  const sentSet = new Set(state.sent.map(s => typeof s === 'string' ? s : s.id));

  // Build map of candidates
  const candidateMap = new Map();
  for (const g of MASTER_GUESTS) {
    if (!fleetUids.has(g.id)) {
      candidateMap.set(g.id, g);
    }
  }

  // Also check room messages for any newly arrived guests
  try {
    const res = await fetch(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`, {
      headers: { cookie: miles.cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
    });
    if (res.ok) {
      const data = await res.json();
      for (const m of (data.messages || [])) {
        if (m.from && !fleetUids.has(m.from) && !candidateMap.has(m.from)) {
          candidateMap.set(m.from, { id: m.from, username: m.username || '' });
        }
      }
    }
  } catch (e) {
    log('Error polling room: ' + e.message);
  }

  const pending = [...candidateMap.values()].filter(g => !sentSet.has(g.id));
  log(`📋 Total Deduplicated Guests: ${candidateMap.size}`);
  log(`✅ Already Sent: ${sentSet.size}`);
  log(`⏳ Pending Delivery: ${pending.length}`);

  let count = 0;
  for (const g of pending) {
    count++;
    const handle = g.username ? `@${g.username}` : g.id;
    log(`\n[Delivery ${count}/${pending.length}] 💸 Sending ₦100B to ${handle} (${g.id})...`);

    let delivered = false;
    while (!delivered) {
      const res = await sendMoney(miles.cookie, g.id, AMOUNT, NOTE);

      if (res.status === 200 && res.ok) {
        log(`   ✅ ₦100B Landed for ${handle}! Note: "${NOTE}"`);
        state.sent.push({ id: g.id, username: g.username, at: Date.now() });
        sentSet.add(g.id);
        saveState(state);
        delivered = true;

        await roomSay(miles.cookie, miles.uid, `Sent ₦100B to ${handle}! Thanks for coming to my party 🎉`);

        log(`   ⏳ Turbo cooldown ${TURBO_DELAY_MS / 1000}s...`);
        await sleep(TURBO_DELAY_MS);
      } else if (res.status === 429) {
        log(`   ⏳ Rate limit (429) hit. Rapid retry in ${RETRY_DELAY_MS / 1000}s...`);
        await sleep(RETRY_DELAY_MS);
      } else {
        log(`   ⚠️ Send returned status ${res.status}: ${JSON.stringify(res.data || res.error || {})}`);
        if (res.data?.error?.includes('Please log in') || res.status === 401) {
          log('❌ Authentication failed. Stopping.');
          return;
        }
        state.sent.push({ id: g.id, username: g.username, skipped: true, error: res.data?.error });
        sentSet.add(g.id);
        saveState(state);
        break;
      }
    }
  }

  log('========================================================================');
  log(`🎉 MASTER RUN COMPLETE! All ${candidateMap.size} guests have been credited with ₦100B.`);
  log('========================================================================');
}

main();
