const fs = require('fs');
const path = require('path');

const OUT_DIR = path.join(__dirname, 'harvested_humans');
const MASTER_FILE = path.join(OUT_DIR, 'humans_master.json');
const USERNAMES_FILE = path.join(OUT_DIR, 'humans_usernames.txt');
const LOG_FILE = path.join(OUT_DIR, 'harvest_24h.log');
const SWEEP_CURSOR_FILE = path.join(OUT_DIR, 'sweep_cursor.txt');
const DIRECTORY_12K_FILE = path.join(__dirname, '..', 'wedding-dm-bot', 'data', 'players_12k.txt');

const HOURS = Math.max(0.1, Number(process.argv[2] || 24));
const DURATION_MS = HOURS * 60 * 60 * 1000;
const LIVE_INTERVAL_MS = 60 * 1000;

const FLEET_ACCOUNTS = [
  ['topetoluru', 'A12d3f4g5h6!@#'],
  ['topetoluru01', 'A12d3f4g5h6!@#'],
  ['tolusuprat', 'A12d3f4g5h6!@#'],
  ['tolarsupra', 'A12d3f4g5h6'],
  ['ridayatun', 'A12d3f4g5h6'],
  ['assfatbeau', 'A12d3f4g5h6'],
  ['assfatbeau1', 'A12d3f4g5h6'],
  ['tolusupra1', 'A12d3f4g5h6'],
  ['tolusupra2', 'A12d3f4g5h6'],
  ['tolusupra3', 'A12d3f4g5h6'],
  ['tolusupra4', 'A12d3f4g5h6'],
  ['tolusupra5', 'A12d3f4g5h6'],
  ['tolusupra6', 'A12d3f4g5h6'],
  ['tolusupra7', 'A12d3f4g5h6'],
  ['tolusupra8', 'A12d3f4g5h6'],
  ['supratolu1', 'A12d3f4g5h6'],
  ['supratolu2', 'A12d3f4g5h6'],
  ['supratolu3', 'A12d3f4g5h6'],
  ['supratolu4', 'A12d3f4g5h6'],
  ['supratolu5', 'A12d3f4g5h6'],
];

const ALWAYS_EXCLUDE = new Set(['milespete', 'valoflaylay']);

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

function loadFleetSet() {
  const uids = new Set();
  const users = new Set(ALWAYS_EXCLUDE);
  for (const [u] of FLEET_ACCOUNTS) users.add(u.toLowerCase());
  const files = [
    'data/accounts.json',
    'data/accounts_87_108_sessions.json',
    'data/accounts_109_208_sessions.json',
    'data/accounts_209_708_sessions.json',
    'data/accounts_remaining_1372_sessions.json',
    'data/followers_fleet_all.json',
    'data/batch_accounts_64_sessions.json',
  ];
  for (const f of files) {
    const fp = path.join(__dirname, f);
    if (!fs.existsSync(fp)) continue;
    try {
      const arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
      for (const a of (Array.isArray(arr) ? arr : Object.values(arr))) {
        const id = String(a?.uid || a?.id || '').toLowerCase().trim();
        const u = String(a?.user || a?.username || '').toLowerCase().replace(/^@/, '').trim();
        if (id) uids.add(id);
        if (u) users.add(u);
      }
    } catch {}
  }
  return { uids, users };
}

async function loginAccount(u, p) {
  try {
    const r = await fetch('https://lagoslife.app/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
      body: JSON.stringify({ username: u, password: p }),
      signal: AbortSignal.timeout(12000),
    });
    const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
    if (r.ok && cookie) return cookie;
  } catch {}
  return '';
}

async function getJsonWithSession(sess, url) {
  if (!sess.cookie) sess.cookie = await loginAccount(sess.u, sess.p);
  if (!sess.cookie) return { data: null, status: 0 };
  try {
    let r = await fetch(url, {
      headers: { cookie: sess.cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(12000),
    });
    if (r.status === 401) {
      sess.cookie = await loginAccount(sess.u, sess.p);
      if (!sess.cookie) return { data: null, status: 401 };
      r = await fetch(url, {
        headers: { cookie: sess.cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(12000),
      });
    }
    if (!r.ok) return { data: null, status: r.status };
    return { data: await r.json().catch(() => null), status: r.status };
  } catch {
    return { data: null, status: 0 };
  }
}

function loadExistingState() {
  const seenUsers = new Set();
  const seenIds = new Set();
  let master = {};

  if (fs.existsSync(MASTER_FILE)) {
    try {
      master = JSON.parse(fs.readFileSync(MASTER_FILE, 'utf8')) || {};
      for (const [id, info] of Object.entries(master)) {
        if (id) seenIds.add(id.toLowerCase());
        if (info?.username) seenUsers.add(String(info.username).toLowerCase().replace(/^@/, ''));
      }
    } catch {}
  }

  for (const txtFile of [USERNAMES_FILE, DIRECTORY_12K_FILE]) {
    if (!fs.existsSync(txtFile)) continue;
    try {
      const lines = fs.readFileSync(txtFile, 'utf8').split(/\r?\n/);
      for (const l of lines) {
        const clean = l.trim().replace(/^@/, '').toLowerCase();
        if (clean) seenUsers.add(clean);
      }
    } catch {}
  }

  return { master, seenUsers, seenIds };
}

function buildPrefixes() {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const common3 = ['ade', 'ola', 'chi', 'sam', 'big', 'lil', 'tom', 'vic', 'dav', 'max', 'dan', 'ben', 'jos', 'mar', 'kel', 'kin', 'que', 'bab', 'boy', 'gir', 'lag', 'abj', 'mr_', 'iam', 'itz', 'the', 'off', 'pro', 'god', 'joy', 'lov', 'sta', 'ric', 'mil', 'don', 'bos', 'chief', 'prince', 'king', 'queen', 'lady', 'lord', 'sir', 'bro', 'sis', 'real', 'official'];
  const all3 = [];
  for (let i = 0; i < letters.length; i++) {
    for (let j = 0; j < letters.length; j++) {
      for (let k = 0; k < letters.length; k++) {
        all3.push(letters[i] + letters[j] + letters[k]);
      }
    }
  }
  const seen = new Set();
  const out = [];
  for (const p of [...common3, ...all3]) {
    if (!seen.has(p)) {
      seen.add(p);
      out.push(p);
    }
  }
  return out;
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const fleet = loadFleetSet();
  const { master, seenUsers, seenIds } = loadExistingState();
  const initialTotal = seenUsers.size;
  let totalAdded = 0;
  let pendingWrite = [];

  const sessions = await Promise.all(
    FLEET_ACCOUNTS.map(async ([u, p]) => ({ u, p, cookie: await loginAccount(u, p) }))
  );
  const activeSessions = sessions.filter((s) => s.cookie);
  log(`Started 20-account fleet harvester (duration=${HOURS}h, activeFleet=${activeSessions.length}/20, existingSeen=${initialTotal}, fleetExcluded=${fleet.users.size})`);

  const tryAdd = (rawId, rawUser, rawName) => {
    const id = String(rawId || '').trim();
    const uname = String(rawUser || '').trim().replace(/^@/, '');
    const lowU = uname.toLowerCase();
    const lowId = id.toLowerCase();
    if (!uname || lowU.length < 2) return;
    if (fleet.users.has(lowU) || (lowId && fleet.uids.has(lowId))) return;
    if (seenUsers.has(lowU) || (lowId && seenIds.has(lowId))) return;

    seenUsers.add(lowU);
    if (lowId) seenIds.add(lowId);
    const key = id || lowU;
    master[key] = { id: id || null, username: uname, name: rawName || uname, foundAt: Date.now() };
    pendingWrite.push(uname);
  };

  const flushPending = (tag) => {
    if (!pendingWrite.length) return 0;
    const batch = pendingWrite;
    pendingWrite = [];
    totalAdded += batch.length;
    fs.writeFileSync(MASTER_FILE, JSON.stringify(master, null, 2));
    fs.appendFileSync(USERNAMES_FILE, batch.join('\n') + '\n');
    if (fs.existsSync(path.dirname(DIRECTORY_12K_FILE))) {
      fs.appendFileSync(DIRECTORY_12K_FILE, '\n' + batch.join('\n'));
    }
    log(`${tag}: +${batch.length} new unique players (totalNew=${totalAdded}, totalKnown=${seenUsers.size})`);
    return batch.length;
  };

  const endAt = Date.now() + DURATION_MS;
  const prefixes = buildPrefixes();
  let cursor = 0;
  try {
    if (fs.existsSync(SWEEP_CURSOR_FILE)) {
      cursor = Math.max(0, Number(fs.readFileSync(SWEEP_CURSOR_FILE, 'utf8').trim()) || 0) % prefixes.length;
    }
  } catch {}

  const liveLoop = async () => {
    let cycle = 0;
    let sessIdx = 0;
    while (Date.now() < endAt) {
      cycle++;
      const s = activeSessions[(sessIdx++) % activeSessions.length];
      const get = (url) => getJsonWithSession(s, url).then((r) => r.data);
      const [pOnline, pMap, gHot, gNew, evs, hunt] = await Promise.all([
        get('https://lagoslife.app/api/players?online=1'),
        get('https://lagoslife.app/api/homes?map=1'),
        get('https://lagoslife.app/api/gist?sort=hot'),
        get('https://lagoslife.app/api/gist?sort=new'),
        get('https://lagoslife.app/api/events'),
        get('https://lagoslife.app/api/hunt'),
      ]);

      for (const p of (pOnline?.players || [])) tryAdd(p.id, p.username, p.name);
      for (const h of (Array.isArray(pMap) ? pMap : (pMap?.homes || []))) tryAdd(h.id, h.username, h.name);
      for (const g of (gHot?.posts || [])) tryAdd(g.userId || g.author?.id, g.username || g.author?.username, g.author?.name);
      for (const g of (gNew?.posts || [])) tryAdd(g.userId || g.author?.id, g.username || g.author?.username, g.author?.name);
      for (const l of (hunt?.leaders || [])) tryAdd('', l, l);

      const evList = evs?.events || evs?.list || [];
      for (const e of evList.slice(0, 10)) {
        if (e?.host?.id) {
          tryAdd(e.host.id, e.host.username, e.host.name);
          const rm = await get('https://lagoslife.app/api/room?host=' + encodeURIComponent(e.host.id) + '&since=0');
          for (const m of (rm?.messages || [])) tryAdd(m.from, m.username, m.username);
        }
      }

      flushPending(`Live #${cycle}`);
      const rem = endAt - Date.now();
      if (rem <= 0) break;
      await new Promise((r) => setTimeout(r, Math.min(LIVE_INTERVAL_MS, rem)));
    }
  };

  const sweepWorker = async (sess) => {
    let localQueries = 0;
    while (Date.now() < endAt) {
      const idx = cursor;
      cursor = (cursor + 1) % prefixes.length;
      const q = prefixes[idx];
      const { data, status } = await getJsonWithSession(sess, 'https://lagoslife.app/api/players?q=' + encodeURIComponent(q));
      if (status === 429) {
        await new Promise((r) => setTimeout(r, 15000));
        continue;
      }
      for (const p of (data?.players || [])) tryAdd(p.id, p.username, p.name);
      localQueries++;
      if (localQueries % 25 === 0) {
        try { fs.writeFileSync(SWEEP_CURSOR_FILE, String(cursor)); } catch {}
        flushPending(`FleetSweep (${sess.u} @ "${q}")`);
      }
      await new Promise((r) => setTimeout(r, 700));
    }
  };

  await Promise.all([
    liveLoop(),
    ...activeSessions.map((s) => sweepWorker(s)),
  ]);

  flushPending('Final flush');
  log(`20-account fleet harvest finished! Added ${totalAdded} brand-new unique players (totalKnown=${seenUsers.size}).`);
})();
