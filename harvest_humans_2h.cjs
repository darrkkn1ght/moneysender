const fs = require('fs');
const path = require('path');

const OUT_DIR = path.join(__dirname, 'harvested_humans');
const MASTER_FILE = path.join(OUT_DIR, 'humans_master.json');
const USERNAMES_FILE = path.join(OUT_DIR, 'humans_usernames.txt');
const LOG_FILE = path.join(OUT_DIR, 'harvest_log.txt');

const HOURS = Math.max(0.1, Number(process.argv[2] || process.env.HARVEST_HOURS || 2));
const DURATION_MS = HOURS * 60 * 60 * 1000;
const INTERVAL_MS = 60 * 1000; // every 60 seconds

const MILESPETE_COOKIE = 'll_hop=1; ll_dev=2l08616a3s395t0d; ll_vid=db257a1301da46278b41; ll_session=f0d51e9534ceb11bd00b2fbfbbdf733eed701be9f784599db680e3cbaee0d1aa; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6ImtKTk9DQnF2RXdsTXZvQUEiLCJlIjoxNzk1NDM2MTE0MTkzfQ.0rsuKLtkeg3KXoqw1GWEGpeTy-VPDErVtylhIVfm4xE';
const HEADERS = {
  cookie: MILESPETE_COOKIE,
  accept: 'application/json',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36'
};

function loadFleetSet() {
  const uids = new Set();
  const users = new Set();
  const files = [
    'data/accounts.json',
    'data/accounts_87_108_sessions.json',
    'data/accounts_109_208_sessions.json',
    'data/accounts_209_708_sessions.json',
    'data/accounts_remaining_1372_sessions.json',
    'data/followers_fleet_all.json'
  ];
  for (const f of files) {
    const fp = path.join(__dirname, f);
    if (!fs.existsSync(fp)) continue;
    try {
      const arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
      for (const a of arr) {
        const id = String(a.uid || a.id || '').toLowerCase().trim();
        const u = String(a.user || a.username || '').toLowerCase().replace(/^@/, '').trim();
        if (id) uids.add(id);
        if (u) users.add(u);
      }
    } catch {}
  }
  return { uids, users };
}

async function getJson(url) {
  try {
    const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return null;
    return await r.json().catch(() => null);
  } catch {
    return null;
  }
}

function logLine(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + '\n');
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const fleet = loadFleetSet();
  const master = new Map();

  // Seed from existing master or active_real_players.json if present
  for (const seedPath of [MASTER_FILE, path.join(__dirname, 'active_real_players.json')]) {
    if (fs.existsSync(seedPath)) {
      try {
        const arr = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
        for (const p of arr) {
          if (p?.id && p?.username && !fleet.uids.has(p.id.toLowerCase()) && !fleet.users.has(p.username.toLowerCase())) {
            master.set(p.id, {
              id: p.id,
              username: p.username,
              name: p.name || p.username,
              online: Boolean(p.online),
              location: p.location || null,
              firstSeenAt: p.firstSeenAt || new Date().toISOString(),
              lastSeenAt: p.lastSeenAt || new Date().toISOString(),
              seenCount: p.seenCount || 1,
              sources: Array.isArray(p.sources) ? p.sources : []
            });
          }
        }
      } catch {}
    }
  }

  const endAt = Date.now() + DURATION_MS;
  let cycle = 0;

  logLine(`Started ${HOURS}-hour human harvester (seed count: ${master.size}). Output: ${OUT_DIR}`);

  while (Date.now() < endAt) {
    cycle++;
    const nowIso = new Date().toISOString();
    let addedThisCycle = 0;

    function record(p, source) {
      if (!p) return;
      const id = String(p.id || p.userId || '').trim();
      const username = String(p.username || '').replace(/^@/, '').trim();
      if (!id || !username) return;
      if (fleet.uids.has(id.toLowerCase()) || fleet.users.has(username.toLowerCase())) return;

      const cur = master.get(id);
      if (!cur) {
        addedThisCycle++;
        master.set(id, {
          id,
          username,
          name: p.name || username,
          online: Boolean(p.online),
          location: p.location || p.city || null,
          firstSeenAt: nowIso,
          lastSeenAt: nowIso,
          seenCount: 1,
          sources: [source]
        });
      } else {
        if (p.online) cur.online = true;
        if (p.location) cur.location = p.location;
        if (p.name && cur.name === cur.username) cur.name = p.name;
        cur.lastSeenAt = nowIso;
        cur.seenCount += 1;
        if (!cur.sources.includes(source)) cur.sources.push(source);
      }
    }

    const [onlineRes, mapRes, gistHot, gistNew, vgRes, evRes, lbLagos, lbAbuja, lbPh, lbAll] = await Promise.all([
      getJson('https://lagoslife.app/api/players?online=1'),
      getJson('https://lagoslife.app/api/homes?map=1'),
      getJson('https://lagoslife.app/api/gist?sort=hot'),
      getJson('https://lagoslife.app/api/gist?sort=new'),
      getJson('https://lagoslife.app/api/vgram?view=everyone'),
      getJson('https://lagoslife.app/api/events'),
      getJson('https://lagoslife.app/api/levels/board?tab=city&city=lagos'),
      getJson('https://lagoslife.app/api/levels/board?tab=city&city=abuja'),
      getJson('https://lagoslife.app/api/levels/board?tab=city&city=ph'),
      getJson('https://lagoslife.app/api/levels/board?tab=all')
    ]);

    (onlineRes?.players || []).forEach((p) => record({ ...p, online: true }, 'players:online'));
    (Array.isArray(mapRes) ? mapRes : (mapRes?.homes || [])).forEach((p) => record(p, 'homes:map'));
    (gistHot?.posts || []).forEach((p) => record(p.author || { id: p.userId, username: p.username }, 'gist:hot'));
    (gistNew?.posts || []).forEach((p) => record(p.author || { id: p.userId, username: p.username }, 'gist:new'));
    (vgRes?.everyone || []).forEach((p) => record({ id: p.userId, username: p.username, name: p.name }, 'vgram:everyone'));

    for (const k of ['hosting', 'invites', 'going', 'past']) {
      (evRes?.[k] || []).forEach((ev) => {
        if (ev?.host) record(ev.host, `events:${k}`);
        (ev?.faces || []).forEach((f) => record(f, `events:${k}:face`));
      });
    }

    for (const [label, lb] of [['board:lagos', lbLagos], ['board:abuja', lbAbuja], ['board:ph', lbPh], ['board:all', lbAll]]) {
      (lb?.rows || []).forEach((r) => record(r, label));
    }

    // Every 15 cycles (~15 min), also sweep a-z, 0-9, _
    if (cycle === 1 || cycle % 15 === 0) {
      const chars = 'abcdefghijklmnopqrstuvwxyz0123456789_'.split('');
      for (let i = 0; i < chars.length; i += 10) {
        const batch = chars.slice(i, i + 10);
        await Promise.all(
          batch.map(async (ch) => {
            const res = await getJson(`https://lagoslife.app/api/players?q=${encodeURIComponent(ch)}`);
            (res?.players || []).forEach((p) => record(p, `search:${ch}`));
          })
        );
      }
    }

    const sorted = [...master.values()].sort(
      (a, b) => Number(b.online) - Number(a.online) || b.seenCount - a.seenCount || a.username.localeCompare(b.username)
    );
    fs.writeFileSync(MASTER_FILE, JSON.stringify(sorted, null, 2));
    fs.writeFileSync(USERNAMES_FILE, sorted.map((p) => `@${p.username}`).join('\n') + '\n');

    logLine(`Cycle #${cycle} | +${addedThisCycle} new | Total unique humans: ${sorted.length}`);

    if (Date.now() + INTERVAL_MS >= endAt) break;
    await new Promise((r) => setTimeout(r, INTERVAL_MS));
  }

  logLine(`${HOURS}-hour harvest complete! Final unique humans: ${master.size}`);
})();
