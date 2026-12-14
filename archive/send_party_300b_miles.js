import fs from 'node:fs';
import crypto from 'node:crypto';

const ACCOUNTS_FILE = './data/accounts.json';
const STATE_FILE = './party_300b_state.json';
const LOG_FILE = './party_300b.log';

const TARGET_AMOUNT = 300_000_000_000; // 300 Billion per recipient
const CHUNK_SIZE = 100_000_000_000;    // 100 Billion max per LagosLife API call
const PIN = '4343';
const NOTE = 'nice party';
const BASE_COOLDOWN_MS = 400; // 400ms Turbo speed matching Treasury website

const RECIPIENTS = [
  { username: 'QueenOfLagosLife', uid: '482169d2ecf64a27963b', name: 'Queen Sarah' },
  { username: '_veebaby', uid: '4edaec88a4e84ec096b1', name: 'Vee' },
  { username: '_MrJoker', uid: '2dd348207daa4aafb6e1', name: 'Dada' },
  { username: 'QuiinOMJ', uid: '963f2b71ca704a7486f2', name: 'OMJ' },
  { username: 'Yvonnes', uid: '3783e4a6d3464e018dd8', name: 'T³ddy' },
  { username: 'divinebaby', uid: '8d6ed50eae0447fc83a8', name: 'Leah' },
  { username: 'Cindyyyyyyyyyyyy', uid: '185f4ed6aa534646b466', name: 'Truelove Benson' },
  { username: 'BigChief', uid: '5628d4e6159d454285fb', name: 'Joyce' }
];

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
    return { recipients: {} };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendChunk(cookie, targetId, amount, note) {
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

async function main() {
  log('========================================================================');
  log('💸 MILESPETE ₦300B PARTY DISTRIBUTION ENGINE');
  log(`🎯 Total Recipients: ${RECIPIENTS.length}`);
  log(`💰 Amount per User: ₦300 Billion (3 x ₦100B chunks)`);
  log(`📝 Caption / Note: "${NOTE}"`);
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const miles = accounts.find(a => a.user === 'milespete' || a.id === 'acc_1');

  if (!miles || !miles.cookie) {
    log('❌ Miles Pete session cookie not found!');
    process.exit(1);
  }

  const cookie = miles.cookie;
  const state = loadState();

  for (let i = 0; i < RECIPIENTS.length; i++) {
    const user = RECIPIENTS[i];
    const username = `@${user.username}`;
    const uid = user.uid;

    if (!state.recipients[uid]) {
      state.recipients[uid] = {
        username: user.username,
        name: user.name,
        totalSent: 0,
        target: TARGET_AMOUNT,
        chunks: [],
        completed: false
      };
    }

    const userState = state.recipients[uid];
    if (userState.completed) {
      log(`⏭️ [${i + 1}/${RECIPIENTS.length}] ${username} already received ₦300B. Skipping.`);
      continue;
    }

    log(`\n👑 [${i + 1}/${RECIPIENTS.length}] Processing ${username} (${user.name}) — Progress: ₦${userState.totalSent / 1e9}B / 300B`);

    while (userState.totalSent < TARGET_AMOUNT) {
      const remaining = TARGET_AMOUNT - userState.totalSent;
      const chunkAmount = Math.min(CHUNK_SIZE, remaining);
      const chunkIdx = userState.chunks.length + 1;

      log(`   💸 Sending chunk ${chunkIdx}/3: ₦${chunkAmount / 1e9}B to ${username}...`);

      let delivered = false;
      while (!delivered) {
        const res = await sendChunk(cookie, uid, chunkAmount, NOTE);

        if (res.ok) {
          log(`      ✅ Chunk ${chunkIdx} delivered! Tx: ${res.data?.id}`);
          userState.totalSent += chunkAmount;
          userState.chunks.push({
            amount: chunkAmount,
            tx: res.data?.id,
            at: new Date().toISOString()
          });

          if (userState.totalSent >= TARGET_AMOUNT) {
            userState.completed = true;
          }
          saveState(state);
          delivered = true;

          log(`      ⏳ Pacing: ${BASE_COOLDOWN_MS}ms before next transfer...`);
          await sleep(BASE_COOLDOWN_MS);
        } else {
          const errMsg = res.data?.error || `HTTP ${res.status}`;
          log(`      ⚠️ Notice for ${username}: ${errMsg}`);

          if (errMsg.toLowerCase().includes('wait a minute') || errMsg.toLowerCase().includes('too many') || res.status === 429) {
            log(`      ⏳ Rate limit (429). Rapid re-check in 2.5s (Turbo)...`);
            await sleep(2500);
          } else {
            log(`      ❌ Permanent transfer error for ${username}: ${errMsg}`);
            break;
          }
        }
      }

      if (!delivered) break;
    }

    log(`🎉 Finished with ${username}! Total delivered: ₦${userState.totalSent / 1e9}B`);
  }

  log('\n========================================================================');
  log('🎉 ALL 8 RECIPIENTS PROCESSED!');
  log('========================================================================');
}

main().catch(e => log('Fatal: ' + e.message));

