import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const ALL_IDS_FILE = './all_player_ids.json';
const MEGA_FILE = './mega_contacts_list.json';
const LOG_FILE = './super_voter_expander_100k.log';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function generate100kVectors() {
  const set = new Set();

  // 1. All 4,096 Hexadecimal Triplets (000 to fff) - Every player ID starts with one of these!
  const hexChars = ['0','1','2','3','4','5','6','7','8','9','a','b','c','d','e','f'];
  for (const h1 of hexChars) {
    for (const h2 of hexChars) {
      for (const h3 of hexChars) {
        set.add(`${h1}${h2}${h3}`);
      }
    }
  }

  // 2. Consonant clusters (C-C-V and C-C-C)
  const clusterPrefixes = [
    'bl', 'br', 'ch', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'kl', 'kr',
    'pl', 'pr', 'sc', 'sh', 'sk', 'sl', 'sm', 'sn', 'sp', 'st', 'sw', 'th', 'tr', 'tw', 'wh'
  ];
  const vowels = ['a', 'e', 'i', 'o', 'u', 'y'];
  for (const cp of clusterPrefixes) {
    for (const v of vowels) {
      set.add(`${cp}${v}`);
    }
  }

  // 3. V-C-C roots
  const vccRoots = [
    'all', 'ann', 'app', 'arr', 'ass', 'att', 'abb', 'acc', 'add', 'aff', 'agg',
    'int', 'ins', 'ind', 'inc', 'und', 'unt', 'unc', 'emp', 'end', 'eng', 'ent',
    'ens', 'est', 'off', 'opt', 'out', 'own', 'art', 'arm', 'ark', 'act', 'ace'
  ];
  for (const r of vccRoots) set.add(r);

  // 4. Common 4-character naming roots
  const fourCharRoots = [
    'john', 'dani', 'davi', 'vict', 'pete', 'paul', 'femi', 'tobi', 'tolu', 'kemi',
    'bola', 'bisi', 'seun', 'yemi', 'wale', 'sola', 'kore', 'dami', 'simi', 'zain',
    'amin', 'musa', 'usma', 'ibra', 'hass', 'ahme', 'sani', 'umar', 'yusu', 'chri',
    'eman', 'samu', 'rich', 'gold', 'mone', 'boss', 'king', 'prin', 'lord', 'star',
    'badd', 'gent', 'fine', 'swag', 'baby', 'girl', 'cool', 'real', 'fast', 'hype',
    'flex', 'vibe', 'plug', 'chef', 'ball', 'game', 'drip', 'wave', 'blaq', 'dark',
    'fire', 'lion', 'wolf', 'moon', 'hero', 'apex', 'luxe', 'pure', 'solo', 'zuko'
  ];
  for (const r of fourCharRoots) set.add(r);

  return Array.from(set);
}

const masterMap = new Map();

function loadMaster() {
  if (fs.existsSync(MEGA_FILE)) {
    try {
      const d = JSON.parse(fs.readFileSync(MEGA_FILE, 'utf8'));
      for (const p of d) {
        if (p.id) masterMap.set(p.id.toLowerCase(), p);
      }
    } catch {}
  }
  if (fs.existsSync(ALL_IDS_FILE)) {
    try {
      const ids = JSON.parse(fs.readFileSync(ALL_IDS_FILE, 'utf8'));
      for (const id of ids) {
        if (id && !masterMap.has(id.toLowerCase())) {
          masterMap.set(id.toLowerCase(), { id: id.toLowerCase() });
        }
      }
    } catch {}
  }
  log(`📂 Ingested current master database: ${masterMap.size} existing unique citizens.`);
}

function saveMaster() {
  const allList = Array.from(masterMap.values());
  try {
    fs.writeFileSync(ALL_IDS_FILE, JSON.stringify(allList.map(p => p.id), null, 2));
    fs.writeFileSync(MEGA_FILE, JSON.stringify(allList, null, 2));
  } catch (e) {
    log(`⚠️ Save error: ${e.message}`);
  }
}

function recordPlayer(p, source) {
  if (!p || !p.id) return false;
  const id = p.id.trim().toLowerCase();
  if (!/^[0-9a-f]{20}$/.test(id)) return false;

  const existing = masterMap.get(id);
  if (!existing) {
    masterMap.set(id, {
      id,
      username: p.username ? p.username.trim() : null,
      name: p.name ? p.name.trim() : null,
      online: Boolean(p.online || p.atHome),
      source
    });
    return true;
  } else {
    let changed = false;
    if (p.username && !existing.username) { existing.username = p.username.trim(); changed = true; }
    if (p.name && (!existing.name || existing.name === 'Player')) { existing.name = p.name.trim(); changed = true; }
    return changed;
  }
}

async function queryPlayerApi(cookie, q) {
  try {
    const res = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`, {
      headers: {
        cookie,
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      }
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      return data.players || [];
    }
  } catch {}
  return [];
}

async function main() {
  log('========================================================================');
  log('🚀 100K MEGA CITIZEN HARVESTER LAUNCHED');
  log('   Target: 100,000+ Unique Lagos Citizens');
  log('   Probing all 4,096 Hex Triplet ID Prefixes (000 to fff) + Consonant Clusters');
  log('========================================================================');

  loadMaster();
  const startCount = masterMap.size;

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const liveAccounts = accounts.filter(a => a.cookie && !['blaqsebastian', 'bigola2823'].includes(a.user));
  log(`⚡ Utilizing ${liveAccounts.length} live fleet accounts for multi-threaded scanning.`);

  const vectors = generate100kVectors();
  log(`🎯 Generated ${vectors.length} unique search vectors to sweep!`);

  let newFound = 0;
  let queriesDone = 0;

  const BATCH_SIZE = liveAccounts.length;
  for (let i = 0; i < vectors.length; i += BATCH_SIZE) {
    const batch = vectors.slice(i, i + BATCH_SIZE);

    const promises = batch.map((q, idx) => {
      const acc = liveAccounts[idx % liveAccounts.length];
      return queryPlayerApi(acc.cookie, q).then(players => {
        let added = 0;
        for (const p of players) {
          if (recordPlayer(p, `hex_mega_${q}`)) added++;
        }
        return added;
      });
    });

    const results = await Promise.all(promises);
    newFound += results.reduce((a, b) => a + b, 0);
    queriesDone += batch.length;

    if (queriesDone % 50 === 0 || queriesDone >= vectors.length) {
      log(`   Progress: ${queriesDone}/${vectors.length} vectors swept | +${newFound} NEW PLAYERS | Total Citizens: ${masterMap.size}`);
      saveMaster();
    }

    await sleep(220); // Safe delay between account rotations
  }

  log('\n🎉 ALL 100K VECTORS SWEPT!');
  log(`   Starting Total:   ${startCount}`);
  log(`   Newly Added:      +${newFound}`);
  log(`   Final Total:      ${masterMap.size} citizens!`);
  saveMaster();
}

main().catch(err => {
  log(`❌ Fatal expander error: ${err.stack || err}`);
});
