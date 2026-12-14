const fs = require('fs');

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
    if (!fs.existsSync(f)) continue;
    try {
      const arr = JSON.parse(fs.readFileSync(f, 'utf8'));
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

(async () => {
  const fleet = loadFleetSet();
  const found = new Map();

  function addPlayer(p, source) {
    if (!p) return;
    const id = String(p.id || p.userId || '').trim();
    const username = String(p.username || '').replace(/^@/, '').trim();
    if (!id || !username) return;
    const existing = found.get(id) || {
      id,
      username,
      name: p.name || username,
      online: Boolean(p.online),
      location: p.location || p.city || null,
      isFleet: fleet.uids.has(id.toLowerCase()) || fleet.users.has(username.toLowerCase()),
      sources: []
    };
    if (p.online) existing.online = true;
    if (p.location && !existing.location) existing.location = p.location;
    if (p.name && existing.name === existing.username) existing.name = p.name;
    if (!existing.sources.includes(source)) existing.sources.push(source);
    found.set(id, existing);
  }

  console.log('Scraping active & online players across LagosLife...');

  // 1. Core live endpoints in parallel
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

  (onlineRes?.players || []).forEach((p) => addPlayer({ ...p, online: true }, 'players:online'));
  (Array.isArray(mapRes) ? mapRes : (mapRes?.homes || [])).forEach((p) => addPlayer(p, 'homes:map'));
  (gistHot?.posts || []).forEach((p) => addPlayer(p.author || { id: p.userId, username: p.username }, 'gist:hot'));
  (gistNew?.posts || []).forEach((p) => addPlayer(p.author || { id: p.userId, username: p.username }, 'gist:new'));
  (vgRes?.everyone || []).forEach((p) => addPlayer({ id: p.userId, username: p.username, name: p.name }, 'vgram:everyone'));

  for (const k of ['hosting', 'invites', 'going', 'past']) {
    (evRes?.[k] || []).forEach((ev) => {
      if (ev?.host) addPlayer(ev.host, `events:${k}`);
      (ev?.faces || []).forEach((f) => addPlayer(f, `events:${k}:face`));
    });
  }

  for (const [label, lb] of [['board:lagos', lbLagos], ['board:abuja', lbAbuja], ['board:ph', lbPh], ['board:all', lbAll]]) {
    (lb?.rows || []).forEach((r) => addPlayer(r, label));
  }

  // 2. Sweep /api/players?q=<char> across a-z, 0-9, _
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789_'.split('');
  for (let i = 0; i < chars.length; i += 10) {
    const batch = chars.slice(i, i + 10);
    await Promise.all(
      batch.map(async (ch) => {
        const res = await getJson(`https://lagoslife.app/api/players?q=${encodeURIComponent(ch)}`);
        (res?.players || []).forEach((p) => addPlayer(p, `search:${ch}`));
      })
    );
  }

  const allPlayers = [...found.values()];
  const realPlayers = allPlayers
    .filter((p) => !p.isFleet)
    .sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username));
  const onlineReal = realPlayers.filter((p) => p.online);

  // Merge into mega_contacts_list.json
  let existingContacts = [];
  if (fs.existsSync('mega_contacts_list.json')) {
    try { existingContacts = JSON.parse(fs.readFileSync('mega_contacts_list.json', 'utf8')); } catch {}
  }
  const contactMap = new Map();
  for (const c of existingContacts) {
    if (c?.id && c?.username) contactMap.set(c.id, c);
  }
  for (const p of allPlayers) {
    contactMap.set(p.id, { id: p.id, username: p.username, name: p.name });
  }
  const mergedContacts = [...contactMap.values()];

  fs.writeFileSync('active_real_players.json', JSON.stringify(realPlayers, null, 2));
  fs.writeFileSync('mega_contacts_list.json', JSON.stringify(mergedContacts, null, 2));

  console.log('=== SCRAPE COMPLETE ===');
  console.log('Total unique players scraped:', allPlayers.length);
  console.log('Real non-fleet active players:', realPlayers.length);
  console.log('Currently ONLINE real players:', onlineReal.length);
  console.log('Updated mega_contacts_list.json total:', mergedContacts.length);
  console.log('Top 15 online real players:', onlineReal.slice(0, 15).map((p) => `@${p.username} (${p.location || 'lagos'})`).join(', '));
})();
