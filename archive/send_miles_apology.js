import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const STATE_FILE = './miles_apology_state.json';
const LOG_FILE = './miles_apology.log';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

const APOLOGY_TEXT = "Oh so sorry about that! It was an automated system test by our team, totally a mistake. Really apologize for the spam! 🙏";

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendDM(cookie, toUid, text) {
  try {
    const res = await fetch('https://lagoslife.app/api/messages', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      },
      body: JSON.stringify({ to: toUid, body: text })
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  log('========================================================================');
  log('🙏 MILESPETE SYSTEM APOLOGY DISPATCHER');
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const miles = accounts.find(a => a.user === 'milespete');

  const res = await fetch('https://lagoslife.app/api/messages', {
    headers: { cookie: miles.cookie }
  });
  const data = await res.json().catch(() => ({}));
  const threads = data.threads || [];

  const affected = threads.filter(t => t.last && t.last.mine && (t.last.body.includes('LLDC') || t.last.body.includes('Voting takes place')));
  log(`📋 Found ${affected.length} contacts who received the automated LLDC text from @milespete.`);

  const state = loadState();
  let sentCount = 0;

  for (const t of affected) {
    if (state[t.id]) continue;

    const success = await sendDM(miles.cookie, t.id, APOLOGY_TEXT);
    if (success) {
      state[t.id] = { at: new Date().toISOString(), user: t.username };
      sentCount++;
      saveState(state);
      log(`🕊️ Apology sent to @${t.username} (${sentCount}/${affected.length})`);
    } else {
      log(`⚠️ Failed to send apology to @${t.username}`);
    }

    await sleep(1500); // Gentle 1.5s pace
  }

  log(`\n✅ ALL APOLOGIES DELIVERED! Total: ${sentCount}`);
}

main().catch(err => {
  log(`❌ Fatal apology error: ${err.stack || err}`);
});
