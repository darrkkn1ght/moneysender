const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const OUT_DIR = path.join(__dirname, 'harvested_humans');
const MASTER_FILE = path.join(OUT_DIR, 'humans_master.json');
const USERNAMES_FILE = path.join(OUT_DIR, 'humans_usernames.txt');
const ACTIVE_ONLY_FILE = path.join(OUT_DIR, 'players_active_only.txt');
const LOG_FILE = path.join(OUT_DIR, 'harvest_24h.log');
const SWEEP_CURSOR_FILE = path.join(OUT_DIR, 'sweep_cursor.txt');
const DIRECTORY_12K_FILE = path.join(__dirname, '..', 'wedding-dm-bot', 'data', 'players_12k.txt');

const CONN = 'postgresql://neondb_owner:npg_DfIgV3XBFN8T@ep-wild-lab-bgexhynw-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full';
const HOURS = Math.max(0.1, Number(process.argv[2] || 24));
const DURATION_MS = HOURS * 60 * 60 * 1000;
const LIVE_INTERVAL_MS = 15 * 1000;
const SWEEP_WORKERS = 60;

const FLEET_20 = [
  ['topetoluru', 'A12d3f4g5h6!@#'], ['topetoluru01', 'A12d3f4g5h6!@#'], ['tolusuprat', 'A12d3f4g5h6!@#'],
  ['tolarsupra', 'A12d3f4g5h6'], ['ridayatun', 'A12d3f4g5h6'], ['assfatbeau', 'A12d3f4g5h6'],
  ['assfatbeau1', 'A12d3f4g5h6'], ['tolusupra1', 'A12d3f4g5h6'], ['tolusupra2', 'A12d3f4g5h6'],
  ['tolusupra3', 'A12d3f4g5h6'], ['tolusupra4', 'A12d3f4g5h6'], ['tolusupra5', 'A12d3f4g5h6'],
  ['tolusupra6', 'A12d3f4g5h6'], ['tolusupra7', 'A12d3f4g5h6'], ['tolusupra8', 'A12d3f4g5h6'],
  ['supratolu1', 'A12d3f4g5h6'], ['supratolu2', 'A12d3f4g5h6'], ['supratolu3', 'A12d3f4g5h6'],
  ['supratolu4', 'A12d3f4g5h6'], ['supratolu5', 'A12d3f4g5h6'],
];

const ALWAYS_EXCLUDE = new Set(['milespete', 'valoflaylay', 'kuronox']);

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

function loadFleetSet(extraUsers) {
  const uids = new Set();
  const users = new Set(ALWAYS_EXCLUDE);
  for (const [u] of FLEET_20) users.add(u.toLowerCase());
  for (const u of extraUsers) users.add(String(u).toLowerCase());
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
  if (!u || !p) return '';
  try {
    const r = await fetch('https://lagoslife.app/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
      body: JSON.stringify({ username: u, password: p }),
      signal: AbortSignal.timeout(10000),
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
  const activeUsers = new Set();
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
      for (const l of fs.readFileSync(txtFile, 'utf8').split(/\r?\n/)) {
        const clean = l.trim().replace(/^@/, '').toLowerCase();
        if (clean) seenUsers.add(clean);
      }
    } catch {}
  }

  if (fs.existsSync(ACTIVE_ONLY_FILE)) {
    try {
      for (const l of fs.readFileSync(ACTIVE_ONLY_FILE, 'utf8').split(/\r?\n/)) {
        const clean = l.trim().replace(/^@/, '').toLowerCase();
        if (clean) activeUsers.add(clean);
      }
    } catch {}
  }

  return { master, seenUsers, seenIds, activeUsers };
}

function buildPrefixes() {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const alnum = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const all3 = [];
  for (let i = 0; i < letters.length; i++) {
    for (let j = 0; j < letters.length; j++) {
      for (let k = 0; k < letters.length; k++) {
        all3.push(letters[i] + letters[j] + letters[k]);
      }
    }
  }
  for (let i = 0; i < letters.length; i++) {
    for (let d = 0; d < 10; d++) {
      for (let d2 = 0; d2 < 10; d2++) {
        all3.push(letters[i] + d + d2);
      }
    }
  }
  return all3;
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const pool = new Pool({ connectionString: CONN });
  const res = await pool.query('SELECT value FROM ms_settings WHERE key = $1', ['gist100_accounts']);
  await pool.end();
  const dbAccts = res.rows[0] ? JSON.parse(res.rows[0].value) : [];

  const sessMap = new Map();
  for (const a of dbAccts) {
    if (a?.username && (a.cookie || a.password)) {
      sessMap.set(a.username.toLowerCase(), { u: a.username, p: a.password || '', cookie: a.cookie || '' });
    }
  }
  for (const [u, p] of FLEET_20) {
    if (!sessMap.has(u.toLowerCase())) sessMap.set(u.toLowerCase(), { u, p, cookie: '' });
  }
  const activeSessions = [...sessMap.values()];
  const fleet = loadFleetSet(activeSessions.map((s) => s.u));
  const { master, seenUsers, seenIds, activeUsers } = loadExistingState();

  let totalAdded = 0;
  let activeAdded = 0;
  let pendingAll = [];
  let pendingActive = [];

  log(`Started 500+ ALL-OUT harvester (fleet=${activeSessions.length}, existingTotal=${seenUsers.size}, existingActive=${activeUsers.size}, fleetExcluded=${fleet.users.size})`);

  const tryAdd = (rawId, rawUser, rawName, isOnlineOrActive = false) => {
    const id = String(rawId || '').trim();
    const uname = String(rawUser || '').trim().replace(/^@/, '');
    const lowU = uname.toLowerCase();
    const lowId = id.toLowerCase();
    if (!uname || lowU.length < 2) return;
    if (fleet.users.has(lowU) || (lowId && fleet.uids.has(lowId))) return;

    if (isOnlineOrActive && !activeUsers.has(lowU)) {
      activeUsers.add(lowU);
      pendingActive.push(uname);
    }

    if (seenUsers.has(lowU) || (lowId && seenIds.has(lowId))) return;
    seenUsers.add(lowU);
    if (lowId) seenIds.add(lowId);
    const key = id || lowU;
    master[key] = { id: id || null, username: uname, name: rawName || uname, active: isOnlineOrActive, foundAt: Date.now() };
    pendingAll.push(uname);
  };

  const flushPending = (tag) => {
    const nAll = pendingAll.length;
    const nAct = pendingActive.length;
    if (!nAll && !nAct) return;
    if (nAll) {
      const b = pendingAll;
      pendingAll = [];
      totalAdded += b.length;
      fs.writeFileSync(MASTER_FILE, JSON.stringify(master, null, 2));
      fs.appendFileSync(USERNAMES_FILE, b.join('\n') + '\n');
      if (fs.existsSync(path.dirname(DIRECTORY_12K_FILE))) {
        fs.appendFileSync(DIRECTORY_12K_FILE, '\n' + b.join('\n'));
      }
    }
    if (nAct) {
      const ba = pendingActive;
      pendingActive = [];
      activeAdded += ba.length;
      fs.appendFileSync(ACTIVE_ONLY_FILE, ba.join('\n') + '\n');
    }
    log(`${tag}: +${nAll} new (totalKnown=${seenUsers.size}), +${nAct} active/online (totalActive=${activeUsers.size})`);
  };

  const endAt = Date.now() + DURATION_MS;
  const prefixes = buildPrefixes();
  let cursor = 0;
  try {
    if (fs.existsSync(SWEEP_CURSOR_FILE)) {
      cursor = Math.max(0, Number(fs.readFileSync(SWEEP_CURSOR_FILE, 'utf8').trim()) || 0) % prefixes.length;
    }
  } catch {}

  let liveSessIdx = 0;
  const liveLoop = async () => {
    let cycle = 0;
    while (Date.now() < endAt) {
      cycle++;
      const s = activeSessions[(liveSessIdx++) % activeSessions.length];
      const get = (url) => getJsonWithSession(s, url).then((r) => r.data);
      const [pOnline, pMap, gHot, gNew, evs, hunt] = await Promise.all([
        get('https://lagoslife.app/api/players?online=1'),
        get('https://lagoslife.app/api/homes?map=1'),
        get('https://lagoslife.app/api/gist?sort=hot'),
        get('https://lagoslife.app/api/gist?sort=new'),
        get('https://lagoslife.app/api/events'),
        get('https://lagoslife.app/api/hunt'),
      ]);

      for (const p of (pOnline?.players || [])) tryAdd(p.id, p.username, p.name, true);
      for (const h of (Array.isArray(pMap) ? pMap : (pMap?.homes || []))) tryAdd(h.id, h.username, h.name, true);
      for (const g of (gHot?.posts || [])) tryAdd(g.userId || g.author?.id, g.username || g.author?.username, g.author?.name, true);
      for (const g of (gNew?.posts || [])) tryAdd(g.userId || g.author?.id, g.username || g.author?.username, g.author?.name, true);
      for (const l of (hunt?.leaders || [])) tryAdd('', l, l, true);

      const evList = evs?.events || evs?.list || [];
      for (const e of evList.slice(0, 20)) {
        if (e?.host?.id) {
          tryAdd(e.host.id, e.host.username, e.host.name, true);
          const rm = await get('https://lagoslife.app/api/room?host=' + encodeURIComponent(e.host.id) + '&since=0');
          for (const m of (rm?.messages || [])) tryAdd(m.from, m.username, m.username, true);
        }
      }

      flushPending(`Live #${cycle}`);
      const rem = endAt - Date.now();
      if (rem <= 0) break;
      await new Promise((r) => setTimeout(r, Math.min(LIVE_INTERVAL_MS, rem)));
    }
  };

  let sweepSessIdx = 0;
  const sweepWorker = async (workerId) => {
    let queries = 0;
    while (Date.now() < endAt) {
      const sess = activeSessions[(sweepSessIdx++) % activeSessions.length];
      const idx = cursor;
      cursor = (cursor + 1) % prefixes.length;
      const q = prefixes[idx];
      const { data, status } = await getJsonWithSession(sess, 'https://lagoslife.app/api/players?q=' + encodeURIComponent(q));
      if (status === 429) {
        await new Promise((r) => setTimeout(r, 10000));
        continue;
      }
      for (const p of (data?.players || [])) {
        tryAdd(p.id, p.username, p.name, Boolean(p.online));
      }
      queries++;
      if (workerId === 0 && queries % 30 === 0) {
        try { fs.writeFileSync(SWEEP_CURSOR_FILE, String(cursor)); } catch {}
        flushPending(`500FleetSweep (@ "${q}")`);
      }
      await new Promise((r) => setTimeout(r, 350));
    }
  };

  await Promise.all([
    liveLoop(),
    ...Array.from({ length: SWEEP_WORKERS }, (_, w) => sweepWorker(w)),
  ]);

  flushPending('Final flush');
  log(`500+ ALL-OUT harvest finished! +${totalAdded} total (totalKnown=${seenUsers.size}), +${activeAdded} active/online (totalActive=${activeUsers.size}).`);
})();
