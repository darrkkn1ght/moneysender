import fs from 'node:fs';

// Sources that record people who actually ATTENDED a party (not just invited)
const JSON_SOURCES = [
  'balances_party_guests_10b.json',
  'batch_party_guests_state.json',
  'batch_new_party_guests_state.json',
  'party_airdrop_10b_state.json',
  'party_airdrop_round2_state.json',
  'party_guests_100b_state.json',
  'current_party_guests.json'
];
const JS_SOURCES = [
  'send_party_guests_10b_now.js',
  'send_party_guests_round2.js',
  'batch_party_guests_10b.js',
  'batch_new_party_guests_10b.js',
  'distribute_10b_party_guests.js',
  'airdrop_party_guests_master.js'
];

const accounts = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));
const fleetNames = new Set(accounts.map(a => (a.user || '').toLowerCase()).filter(Boolean));

const guests = new Map(); // id -> { id, username, sources:Set }
const nameOnly = new Map(); // lowercase username -> username (no id known)

function add(id, username, src) {
  username = (username || '').replace(/^@/, '').trim();
  if (id && fleetUids.has(id)) return;
  if (username && fleetNames.has(username.toLowerCase())) return;
  if (id && /^[a-f0-9]{20}$/.test(id)) {
    const g = guests.get(id) || { id, username: '', sources: new Set() };
    if (username && !g.username) g.username = username;
    g.sources.add(src);
    guests.set(id, g);
  } else if (username) {
    nameOnly.set(username.toLowerCase(), username);
  }
}

function walk(node, src) {
  if (Array.isArray(node)) {
    for (const x of node) {
      if (typeof x === 'string' && /^[a-f0-9]{20}$/.test(x)) add(x, '', src);
      else walk(x, src);
    }
  } else if (node && typeof node === 'object') {
    const id = node.id || node.uid || node.userId || node.from;
    const un = node.username || node.user || node.handle;
    if (typeof id === 'string' || typeof un === 'string') add(typeof id === 'string' ? id : '', typeof un === 'string' ? un : '', src);
    for (const [k, v] of Object.entries(node)) {
      // keys that are uids (maps keyed by id)
      if (/^[a-f0-9]{20}$/.test(k)) {
        add(k, (v && typeof v === 'object' && (v.username || v.name)) || '', src);
      }
      if (v && typeof v === 'object') walk(v, src);
    }
  }
}

for (const f of JSON_SOURCES) {
  if (!fs.existsSync(f)) continue;
  try { walk(JSON.parse(fs.readFileSync(f, 'utf8')), f); } catch (e) { console.log('skip', f, e.message); }
}

const pairRe = /id:\s*["']([a-f0-9]{20})["']\s*,\s*username:\s*["']([^"']+)["']/g;
for (const f of JS_SOURCES) {
  if (!fs.existsSync(f)) continue;
  const txt = fs.readFileSync(f, 'utf8');
  let m;
  while ((m = pairRe.exec(txt))) add(m[1], m[2], f);
}

// Resolve missing usernames via mega contacts
if (fs.existsSync('mega_contacts_list.json')) {
  try {
    const mega = JSON.parse(fs.readFileSync('mega_contacts_list.json', 'utf8'));
    const byId = new Map(mega.filter(p => p.id).map(p => [p.id, p.username]));
    for (const g of guests.values()) if (!g.username && byId.get(g.id)) g.username = byId.get(g.id).replace(/^@/, '');
  } catch {}
}

const list = [...guests.values()].map(g => ({ id: g.id, username: g.username, sources: [...g.sources] }));
for (const g of list) nameOnly.delete((g.username || '').toLowerCase());
const out = { withId: list, usernameOnly: [...nameOnly.values()] };
fs.writeFileSync('all_party_guests_ever.json', JSON.stringify(out, null, 2));

console.log(`Guests with UID: ${list.length}`);
console.log(`  of which have usernames: ${list.filter(g => g.username).length}`);
console.log(`Username-only extras: ${out.usernameOnly.length}`);
console.log(list.map(g => g.username || g.id).join(', '));
