import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const ALL_IDS_FILE = './all_player_ids.json';
const MEGA_FILE = './mega_contacts_list.json';
const LOG_FILE = './reach_100k_citizens_turbo.log';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function generateVectors() {
  const set = new Set();

  // 1. Double-letter consonant roots with vowels (e.g. bba, bbe, bbi, bbo, bbu, dda, ffa, gga, kka, lla, mma, nna, ppa, rra, ssa, tta)
  const doubleConsonants = ['bb', 'dd', 'ff', 'gg', 'kk', 'll', 'mm', 'nn', 'pp', 'rr', 'ss', 'tt'];
  const vowels = ['a', 'e', 'i', 'o', 'u', 'y'];
  for (const dc of doubleConsonants) {
    for (const v of vowels) {
      set.add(`${dc}${v}`);
      set.add(`${v}${dc}`);
    }
  }

  // 2. Common Nigerian full and compound prefixes
  const nigerianRoots = [
    'olum', 'ayod', 'chin', 'chuk', 'emek', 'ibra', 'moha', 'abdu', 'adek', 'ades',
    'temi', 'dami', 'oluw', 'bles', 'prec', 'chin', 'nwac', 'okaf', 'ebuk', 'uche',
    'chis', 'kele', 'ogbe', 'ogoc', 'ogbu', 'akan', 'ekpe', 'etim', 'effi', 'inno',
    'kalu', 'orji', 'ubas', 'igwe', 'anaz', 'enyo', 'uzod', 'nwos', 'okek', 'ezeh',
    'okor', 'onye', 'alad', 'folu', 'gbem', 'kany', 'mobo', 'mode', 'morr', 'motu',
    'omot', 'owol', 'oyeb', 'oyed', 'oyek', 'oyet', 'sade', 'sali', 'sami', 'sanu',
    'sayo', 'segun', 'shol', 'taye', 'titi', 'yomi', 'yuss', 'zack', 'zion', 'zita'
  ];
  for (const r of nigerianRoots) set.add(r);

  // 3. Repeated phonetic pairs (reduplication common in names/handles)
  const pairs = ['ba', 'be', 'bi', 'bo', 'bu', 'da', 'de', 'di', 'do', 'du', 'ka', 'ke', 'ki', 'ko', 'ku', 'la', 'le', 'li', 'lo', 'lu', 'ma', 'me', 'mi', 'mo', 'mu', 'pa', 'pe', 'pi', 'po', 'pu', 'ta', 'te', 'ti', 'to', 'tu', 'ya', 'ye', 'yo', 'za', 'ze', 'zo'];
  for (const p of pairs) {
    set.add(`${p}${p}`);
  }

  // 4. Underscore variations (_00 to _99, _a to _z)
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < alphabet.length; i++) {
    for (let j = 0; j < alphabet.length; j += 2) {
      set.add(`_${alphabet[i]}${alphabet[j]}`);
      set.add(`${alphabet[i]}_${alphabet[j]}`);
    }
  }

  // 5. Letter-number compounds (a01 to z99 sample)
  for (const c of 'abcdefghijklmnopqrstuvwxyz') {
    for (let n = 10; n <= 99; n += 5) {
      set.add(`${c}${n}`);
      set.add(`${n}${c}`);
    }
  }

  return Array.from(set);
}

const masterMap = new Map();

function loadMaster() {
  if (fs.existsSync(MEGA_FILE)) {
    try {
      const d = JSON.parse(fs.readFileSync(MEGA_FILE, 'utf8'));
      for (const p of d) if (p.id) masterMap.set(p.id.toLowerCase(), p);
    } catch {}
  }
  if (fs.existsSync(ALL_IDS_FILE)) {
    try {
      const ids = JSON.parse(fs.readFileSync(ALL_IDS_FILE, 'utf8'));
      for (const id of ids) if (id && !masterMap.has(id.toLowerCase())) masterMap.set(id.toLowerCase(), { id: id.toLowerCase() });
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
  log('⚡ TURBO CITIZEN EXPANDER TO 100,000+ (DEADLINE: 6:00 PM)');
  log('========================================================================');

  loadMaster();
  const startCount = masterMap.size;

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const liveAccounts = accounts.filter(a => a.cookie && !['blaqsebastian', 'bigola2823'].includes(a.user));
  log(`⚡ Utilizing ${liveAccounts.length} live fleet accounts for multi-threaded scanning.`);

  const vectors = generateVectors();
  log(`🎯 Generated ${vectors.length} fresh search vectors to sweep!`);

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
          if (recordPlayer(p, `turbo_100k_${q}`)) added++;
        }
        return added;
      });
    });

    const results = await Promise.all(promises);
    newFound += results.reduce((a, b) => a + b, 0);
    queriesDone += batch.length;

    if (queriesDone % 40 === 0 || queriesDone >= vectors.length) {
      log(`   Progress: ${queriesDone}/${vectors.length} vectors swept | +${newFound} NEW CITIZENS | Total Database: ${masterMap.size}`);
      saveMaster();
    }

    await sleep(180); // Rapid safe speed
  }

  log('\n🎉 TURBO SWEEP COMPLETE!');
  log(`   Starting:  ${startCount}`);
  log(`   New:       +${newFound}`);
  log(`   Final Total: ${masterMap.size} citizens!`);
  saveMaster();
}

main().catch(err => {
  log(`❌ Fatal turbo expander error: ${err.stack || err}`);
});
