import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
};

const LOG_FILE = "./prefix_sweep.log";
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + "\n");
}

const allPlayers = new Map();
const onlinePlayers = new Map();

function addPlayer(p, source) {
  if (!p || !p.id) return;
  const id = p.id.trim().toLowerCase();
  const online = Boolean(p.online);
  const record = {
    id,
    username: p.username || "unknown",
    name: p.name || "",
    online,
    location: p.location || p.home || null,
    atHome: Boolean(p.atHome),
    source
  };

  if (!allPlayers.has(id)) {
    allPlayers.set(id, record);
  } else {
    if (online) allPlayers.get(id).online = true;
    if (record.username && allPlayers.get(id).username === "unknown") {
      allPlayers.get(id).username = record.username;
    }
    if (record.name && !allPlayers.get(id).name) {
      allPlayers.get(id).name = record.name;
    }
  }

  if (online) {
    onlinePlayers.set(id, allPlayers.get(id));
  }
}

async function fetchWithRetry(url, maxRetries = 2) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, { headers });
      if (res.status === 429) {
        log(`⚠️ 429 rate limit on ${url}, waiting 1.5s...`);
        await new Promise(r => setTimeout(r, 1500));
        continue;
      }
      if (!res.ok) {
        return null;
      }
      return await res.json();
    } catch (e) {
      if (attempt === maxRetries) return null;
      await new Promise(r => setTimeout(r, 800));
    }
  }
  return null;
}

async function run() {
  fs.writeFileSync(LOG_FILE, `=== 3-LETTER PREFIX SWEEP STARTED ===\n`);
  log("🚀 Starting comprehensive player discovery sweep...");

  // Phase 1: Homes map (400 houses)
  log("📍 Step 1/4: Fetching live district homes map (400 houses)...");
  const homesData = await fetchWithRetry("https://lagoslife.app/api/homes?map=1");
  if (homesData && Array.isArray(homesData.homes)) {
    for (const h of homesData.homes) {
      addPlayer(h, "homes_map");
    }
    log(`✅ Homes map processed: ${homesData.homes.length} houses | Discovered: ${allPlayers.size} | Live Online: ${onlinePlayers.size}`);
  }

  // Phase 2: Fleet inbox threads (active contacts)
  log("📨 Step 2/4: Fetching fleet inbox threads across accounts...");
  for (const acc of accounts) {
    if (!acc.cookie) continue;
    try {
      const res = await fetch("https://lagoslife.app/api/messages", {
        headers: { cookie: acc.cookie, accept: "application/json" }
      });
      if (res.ok) {
        const msgData = await res.json();
        const threads = msgData.threads || [];
        for (const t of threads) {
          addPlayer(t, `inbox_${acc.user}`);
        }
      }
    } catch {}
  }
  log(`✅ Fleet inboxes processed. Total discovered: ${allPlayers.size} | Live Online: ${onlinePlayers.size}`);

  // Phase 3: Room attendees
  log("🏠 Step 3/4: Fetching party room attendees...");
  const roomData = await fetchWithRetry(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`);
  if (roomData && Array.isArray(roomData.guests)) {
    for (const g of roomData.guests) {
      g.online = true;
      addPlayer(g, "party_room");
    }
  }

  // Phase 4: High-frequency 3-letter prefixes (LagosLife requires min 3 chars for ?q=)
  let prefixes = [
    "ola", "ade", "pri", "kin", "chi", "dav", "dan", "emm", "jus", "ayo",
    "the", "sam", "mar", "vic", "olu", "tra", "sha", "man", "bab", "rea",
    "bad", "she", "ken", "bla", "dam", "sta", "fav", "ric", "bel", "joh",
    "you", "cha", "mic", "jos", "don", "mon", "deb", "fai", "rez", "que",
    "god", "ste", "lov", "joy", "hon", "swe", "bos", "tin", "kel", "tem",
    "keh", "tai", "fol", "toy", "eni", "ope", "fun", "bol", "seg", "top",
    "kay", "kun", "tob", "emi", "chr", "hap", "ble", "dax", "ace", "fly",
    "eli", "leo", "max", "roy", "sam", "ton", "ben", "jay", "tom", "dan",
    "tim", "rob", "bob", "ned", "ted", "ron", "don", "gus", "hal", "ian",
    "art", "rex", "zac", "guy", "bud", "ray", "roy", "lee", "lou", "sid"
  ];

  // Also pull top prefixes from mega_contacts_list.json
  try {
    const list = JSON.parse(fs.readFileSync("./mega_contacts_list.json", "utf8"));
    const freq = {};
    for (const item of list) {
      const clean = (item.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      if (clean.length >= 3 && clean !== "pla") {
        const p = clean.slice(0, 3);
        freq[p] = (freq[p] || 0) + 1;
      }
    }
    const topFromList = Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 80)
      .map(([p]) => p);
    prefixes = Array.from(new Set([...prefixes, ...topFromList]));
  } catch {}

  log(`🔍 Step 4/4: Running 3-letter prefix sweep (${prefixes.length} targeted prefixes)...`);

  let queryCount = 0;
  for (const q of prefixes) {
    queryCount++;
    const data = await fetchWithRetry(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`);
    if (data && Array.isArray(data.players)) {
      for (const p of data.players) {
        addPlayer(p, `prefix_${q}`);
      }
    }

    if (queryCount % 15 === 0 || queryCount === prefixes.length) {
      log(`  Progress: ${queryCount}/${prefixes.length} prefixes queried | Total Discovered: ${allPlayers.size} | Live Online: ${onlinePlayers.size}`);
    }
    await new Promise(r => setTimeout(r, 100));
  }

  // Save results
  const allList = Array.from(allPlayers.values());
  const onlineList = Array.from(onlinePlayers.values());

  fs.writeFileSync("./all_discovered_players.json", JSON.stringify(allList, null, 2));
  fs.writeFileSync("./active_online_players.json", JSON.stringify(onlineList, null, 2));

  log(`\n🎉 PREFIX SWEEP COMPLETED!`);
  log(`📊 Total Discovered Players: ${allList.length}`);
  log(`🟢 Confirmed Online / Active Players: ${onlineList.length}`);
  log(`💾 Saved to active_online_players.json and all_discovered_players.json`);
}

run().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
