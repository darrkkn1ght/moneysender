import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const MEGA_FILE = './mega_contacts_list.json';
const ONLINE_FILE = './active_online_players.json';
const LOG_FILE = './super_voter_expander.log';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Generate extensive high-yield 3-character query roots
function generateTrigrams() {
  const set = new Set();

  const consonants = ['b', 'c', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'w', 'y', 'z'];
  const vowels = ['a', 'e', 'i', 'o', 'u'];
  const allChars = [...consonants, ...vowels, '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '_'];

  // 1. C-V-C and C-V-All (e.g. bal, ban, bar, ba1, ba2...)
  for (const c of consonants) {
    for (const v of vowels) {
      for (const end of allChars) {
        set.add(`${c}${v}${end}`);
      }
    }
  }

  // 2. V-C-V and V-C-C (e.g. ade, ola, emm, ann, abb, ibi, oka, uka...)
  for (const v of vowels) {
    for (const c of consonants) {
      for (const end of vowels) {
        set.add(`${v}${c}${end}`);
      }
    }
  }

  // 3. Number trigrams (001 to 999)
  for (let i = 0; i <= 999; i++) {
    set.add(String(i).padStart(3, '0'));
  }

  // 4. Common Nigerian / African / Gaming name roots
  const commonRoots = [
    'olu', 'ade', 'chi', 'eze', 'chw', 'ife', 'iba', 'oka', 'uka', 'nke', 'ngo', 'oba',
    'ola', 'omo', 'bis', 'bol', 'fol', 'seu', 'kem', 'fun', 'fem', 'tob', 'tol', 'ayo',
    'bab', 'dam', 'sim', 'zai', 'ami', 'mus', 'usm', 'ibr', 'has', 'ahm', 'san', 'ali',
    'uma', 'yus', 'dan', 'dav', 'mic', 'vic', 'joh', 'jos', 'pet', 'pau', 'fav', 'pra',
    'ble', 'mer', 'pea', 'glo', 'chr', 'ema', 'sam', 'ric', 'gol', 'mon', 'bos', 'kin',
    'pri', 'lor', 'don', 'sta', 'bad', 'gen', 'fin', 'swa', 'bab', 'gir', 'boy', 'sex',
    'coo', 'rea', 'fas', 'big', 'hot', 'lit', 'vip', 'ski', 'ice', 'fly', 'don', 'ceo'
  ];
  for (const r of commonRoots) set.add(r);

  return Array.from(set);
}

const masterMap = new Map();
const onlineMap = new Map();

function loadMaster() {
  try {
    if (fs.existsSync(MEGA_FILE)) {
      const d = JSON.parse(fs.readFileSync(MEGA_FILE, 'utf8'));
      for (const p of d) {
        if (p.id) masterMap.set(p.id.toLowerCase(), p);
      }
    }
  } catch {}

  try {
    if (fs.existsSync(ONLINE_FILE)) {
      const d = JSON.parse(fs.readFileSync(ONLINE_FILE, 'utf8'));
      for (const p of d) {
        if (p.id) onlineMap.set(p.id.toLowerCase(), p);
      }
    }
  } catch {}

  log(`📂 Ingested master database: ${masterMap.size} existing unique players.`);
}

function saveMaster() {
  const allList = Array.from(masterMap.values());
  const onList = Array.from(onlineMap.values());
  try {
    fs.writeFileSync(MEGA_FILE, JSON.stringify(allList, null, 2));
    fs.writeFileSync(ONLINE_FILE, JSON.stringify(onList, null, 2));
    fs.writeFileSync('./all_player_ids.json', JSON.stringify(allList.map(p => p.id), null, 2));
  } catch (e) {
    log(`⚠️ Save master error: ${e.message}`);
  }
}

function recordPlayer(p, source) {
  if (!p || !p.id) return false;
  const id = p.id.trim().toLowerCase();
  if (!/^[0-9a-f]{20}$/.test(id)) return false;

  const isOnline = Boolean(p.online || p.atHome);
  const existing = masterMap.get(id);

  if (!existing) {
    const entry = {
      id,
      username: p.username ? p.username.trim() : null,
      name: p.name ? p.name.trim() : null,
      online: isOnline,
      atHome: Boolean(p.atHome),
      source
    };
    masterMap.set(id, entry);
    if (isOnline) onlineMap.set(id, entry);
    return true;
  } else {
    let changed = false;
    if (p.username && !existing.username) { existing.username = p.username.trim(); changed = true; }
    if (p.name && (!existing.name || existing.name === 'Player')) { existing.name = p.name.trim(); changed = true; }
    if (isOnline && !existing.online) { existing.online = true; onlineMap.set(id, existing); changed = true; }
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
  log('🚀 SUPER VOTER DATABASE EXPANDER LAUNCHED');
  log('========================================================================');

  loadMaster();
  const startCount = masterMap.size;

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  // Use active fleet accounts for parallel queries
  const liveAccounts = accounts.filter(a => a.cookie && !['blaqsebastian', 'bigola2823'].includes(a.user));
  log(`⚡ Utilizing ${liveAccounts.length} live fleet accounts for multi-threaded scanning.`);

  const trigrams = generateTrigrams();
  log(`🎯 Generated ${trigrams.length} unique 3-character search vectors!`);

  let newFound = 0;
  let queryCount = 0;

  // Process in chunks across live accounts
  const BATCH_SIZE = liveAccounts.length;
  for (let i = 0; i < trigrams.length; i += BATCH_SIZE) {
    const batch = trigrams.slice(i, i + BATCH_SIZE);

    const promises = batch.map((q, idx) => {
      const acc = liveAccounts[idx % liveAccounts.length];
      return queryPlayerApi(acc.cookie, q).then(players => {
        let added = 0;
        for (const p of players) {
          if (recordPlayer(p, `super_expand_${q}`)) added++;
        }
        return added;
      });
    });

    const results = await Promise.all(promises);
    const batchAdded = results.reduce((a, b) => a + b, 0);
    newFound += batchAdded;
    queryCount += batch.length;

    if (queryCount % 40 === 0 || queryCount >= trigrams.length) {
      log(`   Progress: ${queryCount}/${trigrams.length} queries swept | +${newFound} BRAND NEW PLAYERS | Total Database: ${masterMap.size} citizens`);
      saveMaster();
    }

    await sleep(250); // Safe delay between account rotations
  }

  log('\n🎉 ALL QUERY VECTORS SWEPT!');
  log(`   Starting Total:   ${startCount}`);
  log(`   Newly Captured:   +${newFound}`);
  log(`   Final Master DB:  ${masterMap.size} unique citizens!`);
  saveMaster();
}

main().catch(err => {
  log(`❌ Fatal expander error: ${err.stack || err}`);
});
