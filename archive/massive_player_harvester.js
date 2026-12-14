import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const MEGA_FILE = "./mega_contacts_list.json";
const TXT_FILE = "./all_player_ids.txt";
const ONLINE_FILE = "./active_online_players.json";
const LOG_FILE = "./massive_player_harvester.log";
const LOCATIONS_FILE = "./all_extracted_locations.json";

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + "\n");
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36"
};

const masterMap = new Map();
const onlineMap = new Map();
let initialCount = 0;
let newFoundCount = 0;

function loadMaster() {
  try {
    if (fs.existsSync(MEGA_FILE)) {
      const data = JSON.parse(fs.readFileSync(MEGA_FILE, "utf8"));
      for (const p of data) {
        if (p.id) masterMap.set(p.id.toLowerCase(), p);
      }
    }
  } catch (e) {
    log(`⚠️ Error reading ${MEGA_FILE}: ${e.message}`);
  }

  try {
    if (fs.existsSync(ONLINE_FILE)) {
      const on = JSON.parse(fs.readFileSync(ONLINE_FILE, "utf8"));
      for (const p of on) {
        if (p.id) onlineMap.set(p.id.toLowerCase(), p);
      }
    }
  } catch {}

  initialCount = masterMap.size;
  log(`📂 Master Database Loaded: ${initialCount} existing unique players.`);
}

function saveMaster() {
  const allList = Array.from(masterMap.values());
  const onList = Array.from(onlineMap.values());
  try {
    fs.writeFileSync(MEGA_FILE, JSON.stringify(allList, null, 2));
    fs.writeFileSync(ONLINE_FILE, JSON.stringify(onList, null, 2));
    fs.writeFileSync(TXT_FILE, allList.map(p => p.id).join("\n") + "\n");
  } catch (e) {
    log(`⚠️ Error saving master files: ${e.message}`);
  }
}

function recordPlayer(p, source) {
  if (!p) return false;
  const id = p.id || p._id || p.with;
  if (!id || typeof id !== "string") return false;
  const cleanId = id.trim().toLowerCase();
  if (!/^[0-9a-f]{20}$/.test(cleanId)) return false;

  const isOnline = Boolean(p.online || p.atHome);
  const existing = masterMap.get(cleanId);

  if (!existing) {
    const entry = {
      id: cleanId,
      username: p.username || null,
      name: p.name || null,
      online: isOnline,
      atHome: Boolean(p.atHome),
      source
    };
    masterMap.set(cleanId, entry);
    if (isOnline) onlineMap.set(cleanId, entry);
    newFoundCount++;
    return true;
  } else {
    if (p.username && !existing.username) existing.username = p.username;
    if (p.name && (!existing.name || existing.name === "Player")) existing.name = p.name;
    if (isOnline) {
      existing.online = true;
      onlineMap.set(cleanId, existing);
    }
    if (p.atHome) existing.atHome = true;
    return false;
  }
}

async function harvestVenues() {
  log("\n🏛️ [Phase 1/3] Probing All 133 Cross-City Game World Venues...");
  let venues = [];
  try {
    if (fs.existsSync(LOCATIONS_FILE)) {
      venues = JSON.parse(fs.readFileSync(LOCATIONS_FILE, "utf8"));
    }
  } catch {}

  if (!venues.length) {
    venues = ["bananaIsland", "island", "mainland", "lekki", "clubEko", "shrine", "beach", "unilag", "ekoHotels", "market"];
  }

  log(`   Scanning ${venues.length} venues across Lagos, Abuja, and Port Harcourt...`);
  let vCount = 0;
  let vFound = 0;

  for (const v of venues) {
    vCount++;
    const locId = typeof v === "string" ? v : (v.id || v.location);
    if (!locId) continue;

    try {
      const res = await fetch("https://lagoslife.app/api/world", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ location: locId })
      });
      if (res.ok) {
        const data = await res.json();
        for (const g of (data.guests || [])) {
          if (recordPlayer(g, `venue_${locId}`)) vFound++;
        }
        for (const p of (data.players || [])) {
          if (recordPlayer(p, `venue_${locId}`)) vFound++;
        }
      }
    } catch {}

    if (vCount % 25 === 0 || vCount === venues.length) {
      log(`   Venue Progress: ${vCount}/${venues.length} probed | +${vFound} new players | Total: ${masterMap.size}`);
      saveMaster();
    }
    await sleep(80);
  }
  log(`✅ Phase 1 Complete! Added ${vFound} new venue players.`);
}

async function harvestAffixes() {
  log("\n🎯 [Phase 2/3] Sweeping Gaming Affixes & Numeric Trigrams...");

  const trigrams = new Set();

  // 1. Numbers and numeric endings
  const numSuffixes = [
    "001", "002", "007", "000", "100", "200", "300", "400", "500", "600", "700", "800", "900",
    "111", "222", "333", "444", "555", "666", "777", "888", "999", "123", "234", "345", "456",
    "567", "678", "789", "012", "023", "2k1", "2k2", "2k3", "2k4", "2k5", "2k6"
  ];
  for (const s of numSuffixes) trigrams.add(s);

  // 2. Underscore digit combos: _01 to _99
  for (let i = 1; i <= 99; i++) {
    const pad = i < 10 ? `0${i}` : `${i}`;
    trigrams.add(`_${pad}`);
    trigrams.add(`${pad}_`);
  }

  // 3. Gamer Slang & Handle Affixes
  const slang = [
    "szn", "bad", "boy", "ceo", "omo", "vip", "lit", "vib", "hot", "fly", "ice",
    "ski", "don", "bae", "bar", "kid", "bro", "sis", "doc", "gov", "law", "top",
    "gen", "cap", "god", "pro", "war", "axe", "spy", "sun", "sky", "win", "red",
    "blk", "wht", "yel", "blu", "gre", "cas", "coi", "mon", "gol", "fle", "guc",
    "lam", "cry", "dro", "plu", "che", "lio", "tig", "neo", "gun", "zen", "max"
  ];
  for (const s of slang) trigrams.add(s);

  // 4. Underscore two-letter gamer tags: _xx, _og, _ng, _fx...
  const shortTags = ["xx", "og", "ng", "fx", "dc", "bg", "bb", "gk", "fc", "tm", "hq", "jr", "sr", "dr", "mr", "dj"];
  for (const t of shortTags) {
    trigrams.add(`_${t}`);
    trigrams.add(`${t}_`);
    trigrams.add(`x${t}`);
  }

  // 5. Consonant-vowel-number combinations
  const cList = ["b", "d", "k", "l", "m", "s", "t", "z"];
  const vList = ["a", "e", "i", "o", "u"];
  for (const c of cList) {
    for (const v of vList) {
      for (let n = 1; n <= 9; n++) {
        trigrams.add(`${c}${v}${n}`);
      }
    }
  }

  const queryList = Array.from(trigrams);
  log(`   Generated ${queryList.length} high-probability query roots. Sweeping live search API...`);

  let count = 0;
  let affFound = 0;

  for (const q of queryList) {
    count++;
    try {
      const res = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`, { headers });
      if (res.ok) {
        const data = await res.json();
        const players = data.players || [];
        for (const p of players) {
          if (recordPlayer(p, `affix_${q}`)) {
            affFound++;
          }
        }
      }
    } catch {}

    if (count % 35 === 0 || count === queryList.length) {
      log(`   Search Progress: ${count}/${queryList.length} roots | +${affFound} new players | Total: ${masterMap.size}`);
      saveMaster();
    }
    await sleep(75);
  }
  log(`✅ Phase 2 Complete! Added ${affFound} new affix players.`);
}

async function liveMapAndHomes() {
  log("\n🏡 Querying live map homes & current world guests...");
  let mapFound = 0;
  try {
    const res = await fetch("https://lagoslife.app/api/homes?map=1", { headers });
    if (res.ok) {
      const data = await res.json();
      for (const h of (data.homes || [])) {
        if (recordPlayer(h, "map_homes")) mapFound++;
      }
    }
  } catch {}

  try {
    const res = await fetch("https://lagoslife.app/api/world", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({})
    });
    if (res.ok) {
      const data = await res.json();
      for (const g of (data.guests || [])) {
        if (recordPlayer(g, "world_roaming")) mapFound++;
      }
    }
  } catch {}

  log(`   Live map sweep added ${mapFound} new players. Current online total: ${onlineMap.size}`);
  saveMaster();
}

async function main() {
  log("==================================================");
  log("🚀 LAGOSLIFE MASSIVE PLAYER HARVESTER LAUNCHED");
  log("==================================================");

  loadMaster();

  // Phase 1: 133 Cross-city venues
  await harvestVenues();

  // Phase 2: Gaming Affixes & Number Trigrams
  await harvestAffixes();

  // Live map check
  await liveMapAndHomes();

  log(`\n🎉 INITIAL MASS HARVEST PASS COMPLETE!`);
  log(`   📊 Starting Total:     ${initialCount}`);
  log(`   ✨ Brand New Discovered: +${newFoundCount}`);
  log(`   🏆 New Master Database: ${masterMap.size} unique players`);
  log(`   🟢 Confirmed Online:    ${onlineMap.size} players`);
  saveMaster();

  // Phase 3: Standing daemon loop every 8 minutes
  log(`\n🔁 [Phase 3/3] Entering Standing Daemon Mode (checking every 8 minutes)...`);
  while (true) {
    await sleep(8 * 60 * 1000);
    log(`⏰ Running scheduled 8-minute harvest pulse...`);
    const before = masterMap.size;
    await liveMapAndHomes();
    const diff = masterMap.size - before;
    log(`   Pulse complete: +${diff} new players captured. Master count: ${masterMap.size}`);
  }
}

main().catch(err => {
  log(`❌ Fatal error in harvester: ${err.stack || err}`);
  process.exit(1);
});
