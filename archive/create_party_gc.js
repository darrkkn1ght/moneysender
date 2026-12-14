import fs from 'node:fs';

const NAME = 'Milespete Party Fam 🎉';
const EMOJI = '🍾';
const LOG_FILE = './party_gc.log';
const STATE_FILE = './party_gc_state.json';
const DELAY_MS = 2500;

const sleep = ms => new Promise(r => setTimeout(r, ms));
function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch {}
}

const accounts = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user === 'milespete');
const headers = {
  cookie: miles.cookie,
  'content-type': 'application/json',
  accept: 'application/json',
  'user-agent': 'Mozilla/5.0'
};

async function squads(body) {
  const res = await fetch('https://lagoslife.app/api/squads', {
    method: body ? 'POST' : 'GET',
    headers,
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function resolveUsername(id) {
  try {
    const res = await fetch('https://lagoslife.app/api/players?q=' + id, { headers });
    const d = await res.json().catch(() => ({}));
    const p = (d.players || []).find(x => x.id === id);
    return p?.username || '';
  } catch { return ''; }
}

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); }
  catch { return { squadId: null, added: [], failed: [] }; }
}
function saveState(s) { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)); }

async function main() {
  const guests = JSON.parse(fs.readFileSync('all_party_guests_ever.json', 'utf8')).withId;
  const state = loadState();

  // Resolve missing usernames
  for (const g of guests) {
    if (!g.username) {
      g.username = await resolveUsername(g.id);
      log(`Resolve ${g.id} -> ${g.username || '(not found)'}`);
    }
  }
  const usernames = [...new Set(guests.map(g => g.username).filter(Boolean))];
  log(`Party guests with usernames: ${usernames.length}`);

  // Create (or reuse) the squad
  if (!state.squadId) {
    const existing = await squads();
    const found = (existing.data.squads || []).find(s => s.name === NAME && s.owner);
    if (found) {
      state.squadId = found.id;
      log(`Reusing existing squad ${found.id}`);
    } else {
      const r = await squads({ op: 'create', name: NAME, emoji: EMOJI, invite: [] });
      log(`Create -> ${r.status} ${JSON.stringify(r.data)}`);
      state.squadId = r.data.id || r.data.squad?.id || null;
      if (!state.squadId) {
        // Fetch list to find it
        const after = await squads();
        const s = (after.data.squads || []).find(x => x.name === NAME && x.owner);
        state.squadId = s?.id || null;
      }
      if (!state.squadId) {
        log('❌ Could not create squad. Stopping.');
        return;
      }
    }
    saveState(state);
  }
  log(`Squad ID: ${state.squadId}`);

  const done = new Set([...state.added, ...state.failed.map(f => f.username)].map(u => u.toLowerCase()));
  for (const u of usernames) {
    if (done.has(u.toLowerCase())) continue;
    let tries = 0;
    while (tries < 4) {
      tries++;
      const r = await squads({ op: 'invite', id: state.squadId, username: u });
      if (r.status === 200) {
        log(`✅ Added @${u}`);
        state.added.push(u);
        break;
      } else if (r.status === 429) {
        log(`⏳ 429 on @${u}, waiting 8s`);
        await sleep(8000);
      } else {
        log(`⚠️ @${u}: ${r.status} ${JSON.stringify(r.data)}`);
        state.failed.push({ username: u, status: r.status, error: r.data?.error || '' });
        if (/full|max|limit/i.test(r.data?.error || '')) {
          saveState(state);
          log('❌ Squad appears full. Stopping.');
          return;
        }
        break;
      }
    }
    saveState(state);
    await sleep(DELAY_MS);
  }

  await squads({ op: 'send', id: state.squadId, body: 'Welcome to the Milespete Party Fam 🎉 Everyone here has partied with us. Next party announcements drop here first 🍾' });
  log(`🎉 Done. Added: ${state.added.length}, Failed: ${state.failed.length}`);
}

main();
