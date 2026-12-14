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
    return { sent: [], queue: [] };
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

// Known party guests seen across the night
const SEED_GUESTS = [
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
  { id: '7b17dab5715d43c1b042', username: '_iamking_' }
];

async function fetchLiveRoomGuests(cookie, hostUid, fleetUids) {
  const map = new Map();

  for (const g of SEED_GUESTS) {
    if (!fleetUids.has(g.id)) {
      map.set(g.id, g);
    }
  }

  try {
    const res = await fetch(`https://lagoslife.app/api/room?host=${hostUid}&since=0`, {
      headers: { cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
    });
    if (res.ok) {
      const data = await res.json();
      for (const m of (data.messages || [])) {
        if (m.from && !fleetUids.has(m.from)) {
          if (!map.has(m.from)) {
            map.set(m.from, { id: m.from, username: m.username || '' });
          }
        }
      }
    }
  } catch (e) {
    log('Error polling room: ' + e.message);
  }

  return [...map.values()];
}

async function main() {
  log('========================================================================');
  log('🎉 MILESPETE: ₦100B GIFT DISPATCHER TO ALL PARTY GUESTS');
  log(`   Amount: ₦${(AMOUNT / 1e9).toFixed(0)}B per person`);
  log(`   Note: "${NOTE}"`);
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const miles = accounts.find(a => a.user === 'milespete');
  if (!miles) {
    log('❌ Miles Pete account not found!');
    process.exit(1);
  }

  const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));
  log(`👑 Host: @milespete (UID: ${miles.uid})`);

  const state = loadState();
  const sentSet = new Set(state.sent.map(s => typeof s === 'string' ? s : s.id));

  const allGuests = await fetchLiveRoomGuests(miles.cookie, miles.uid, fleetUids);
  log(`👥 Identified ${allGuests.length} total party guests!`);

  let count = 0;
  for (let i = 0; i < allGuests.length; i++) {
    const g = allGuests[i];
    if (sentSet.has(g.id)) {
      continue;
    }

    const handle = g.username ? `@${g.username}` : g.id;
    count++;
    log(`\n[#${count}] 💸 Sending ₦100B to ${handle} (${g.id})...`);

    let delivered = false;
    while (!delivered) {
      const res = await sendMoney(miles.cookie, g.id, AMOUNT, NOTE);

      if (res.status === 200 && res.ok) {
        log(`   ✅ ₦100B Landed for ${handle}! Note: "${NOTE}"`);
        state.sent.push({ id: g.id, username: g.username, at: Date.now() });
        sentSet.add(g.id);
        saveState(state);
        delivered = true;

        // Announce in party room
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
        // If recipient cannot receive or invalid, record and move on
        state.sent.push({ id: g.id, username: g.username, skipped: true, error: res.data?.error });
        sentSet.add(g.id);
        saveState(state);
        break;
      }
    }
  }

  log('========================================================================');
  log(`🎉 ALL IDENTIFIED PARTY GUESTS SENT ₦100B! Total rewarded: ${count}`);
  log('========================================================================');
}

main();
