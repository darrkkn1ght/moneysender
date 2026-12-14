import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
};

const LOG_FILE = "./expand_mega_contacts.log";
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + "\n");
}

const allMap = new Map();
const onlineMap = new Map();

function addContact(id, name, username, source, online = false) {
  if (!id || typeof id !== "string") return;
  const cleanId = id.trim().toLowerCase();
  if (!/^[0-9a-f]{20}$/.test(cleanId)) return;

  const existing = allMap.get(cleanId);
  if (!existing) {
    allMap.set(cleanId, {
      id: cleanId,
      username: username && typeof username === "string" ? username.trim() : null,
      name: name && typeof name === "string" ? name.trim() : null,
      online: Boolean(online),
      source
    });
  } else {
    if (username && !existing.username) existing.username = username.trim();
    if (name && (!existing.name || existing.name === "Player")) existing.name = name.trim();
    if (online) existing.online = true;
  }

  if (online || (existing && existing.online)) {
    onlineMap.set(cleanId, allMap.get(cleanId));
  }
}

// 1. Ingest all local files
log("📂 Step 1/5: Loading all existing local databases...");

// 1.1 mega_contacts_list.json
try {
  const d = JSON.parse(fs.readFileSync("./mega_contacts_list.json", "utf8"));
  for (const item of d) addContact(item.id, item.name, item.username, "mega_contacts_list");
} catch {}

// 1.2 all_discovered_players.json
try {
  const d = JSON.parse(fs.readFileSync("./all_discovered_players.json", "utf8"));
  for (const item of d) addContact(item.id, item.name, item.username, "discovered_players", item.online);
} catch {}

// 1.3 all_contacts_combined.json
try {
  const d = JSON.parse(fs.readFileSync("./all_contacts_combined.json", "utf8"));
  for (const item of d) addContact(item.id, item.name, item.username, "all_contacts_combined");
} catch {}

// 1.4 inbox_threads_full.json
try {
  const d = JSON.parse(fs.readFileSync("./inbox_threads_full.json", "utf8"));
  for (const item of d) {
    addContact(item.with || item.id, item.name, item.username, "inbox_threads", item.online);
    if (Array.isArray(item.messages)) {
      for (const m of item.messages) {
        addContact(m.sender || m.from || m.to, null, null, "inbox_messages");
      }
    }
  }
} catch {}

// 1.5 recipients_to_message.json
try {
  const d = JSON.parse(fs.readFileSync("./recipients_to_message.json", "utf8"));
  for (const item of d) addContact(item.id, item.name, item.username, "recipients_to_message");
} catch {}

// 1.6 current_incoming_messages.json
try {
  const d = JSON.parse(fs.readFileSync("./current_incoming_messages.json", "utf8"));
  for (const item of d) addContact(item.sender || item.from || item.id, item.name, item.username, "incoming_messages");
} catch {}

// 1.7 discovery_results.json
try {
  const d = JSON.parse(fs.readFileSync("./discovery_results.json", "utf8"));
  function scan(obj) {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && /^[0-9a-f]{20}$/i.test(v)) {
        addContact(v, obj.name || null, obj.username || null, "discovery_results");
      } else if (typeof v === "object") {
        scan(v);
      }
    }
  }
  scan(d);
} catch {}

// 1.8 whot_discovery.json
try {
  const d = JSON.parse(fs.readFileSync("./whot_discovery.json", "utf8"));
  function scanWhot(obj) {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && /^[0-9a-f]{20}$/i.test(v)) {
        addContact(v, obj.name || null, obj.username || null, "whot_discovery");
      } else if (typeof v === "object") {
        scanWhot(v);
      }
    }
  }
  scanWhot(d);
} catch {}

// 1.9 club_discovery.json
try {
  const d = JSON.parse(fs.readFileSync("./club_discovery.json", "utf8"));
  function scanClub(obj) {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && /^[0-9a-f]{20}$/i.test(v)) {
        addContact(v, obj.name || null, obj.username || null, "club_discovery");
      } else if (typeof v === "object") {
        scanClub(v);
      }
    }
  }
  scanClub(d);
} catch {}

log(`✅ Base local contacts loaded: ${allMap.size} unique profiles.`);

async function fetchJson(url) {
  try {
    const res = await fetch(url, { headers });
    if (res.status === 429) {
      await new Promise(r => setTimeout(r, 1200));
      return null;
    }
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function run() {
  // Step 2: Ecosystem endpoints
  log("🌐 Step 2/5: Harvesting from game world modules (shops, companies, jobs, government, homes)...");
  
  const homes = await fetchJson("https://lagoslife.app/api/homes?map=1");
  if (homes && Array.isArray(homes.homes)) {
    for (const h of homes.homes) addContact(h.id, h.name, h.username, "homes_map", h.online);
  }

  const shops = await fetchJson("https://lagoslife.app/api/shop");
  if (shops && Array.isArray(shops.shops)) {
    for (const s of shops.shops) addContact(s.owner || s.id, s.name, s.username, "shops");
  }

  const companies = await fetchJson("https://lagoslife.app/api/company");
  if (companies && Array.isArray(companies.snap)) {
    for (const c of companies.snap) {
      addContact(c.owner || c.ceo, c.name, null, "companies");
    }
  }

  const jobs = await fetchJson("https://lagoslife.app/api/jobs");
  if (jobs && Array.isArray(jobs.board)) {
    for (const j of jobs.board) addContact(j.poster || j.from, j.title, null, "jobs");
  }

  const gov = await fetchJson("https://lagoslife.app/api/gov?full=1");
  if (gov && gov.governor) {
    addContact(gov.governor.id, gov.governor.name, gov.governor.username, "governor");
  }

  log(`✅ Ecosystem processed. Total contacts now: ${allMap.size}`);

  // Step 3: Fleet inboxes
  log("📨 Step 3/5: Checking inboxes across fleet accounts...");
  for (const acc of accounts) {
    if (!acc.cookie) continue;
    try {
      const res = await fetch("https://lagoslife.app/api/messages", {
        headers: { cookie: acc.cookie, accept: "application/json" }
      });
      if (res.ok) {
        const d = await res.json();
        for (const t of d.threads || []) {
          addContact(t.with || t.id, t.name, t.username, `inbox_${acc.user}`, t.online);
        }
      }
    } catch {}
  }
  log(`✅ Fleet inboxes processed. Total contacts now: ${allMap.size}`);

  // Step 4: Massive prefix expansion sweep
  log("🔍 Step 4/5: Generating high-yield 3-letter search roots...");

  // Generate a broad array of syllables:
  // 1. All Nigerian cultural & name roots
  const naijaRoots = [
    "olu", "ade", "chi", "eze", "oba", "ifa", "ibe", "ofu", "uke", "oke", "oji", "ogo",
    "eka", "ani", "eme", "ony", "ngo", "nwa", "ama", "ume", "uzo", "uka", "uba", "ije",
    "oka", "ndi", "aha", "aku", "agu", "ilo", "tai", "keh", "ayo", "tem", "fol", "toy",
    "eni", "ope", "fun", "bol", "seg", "kay", "kun", "tob", "fay", "rot", "bisi", "buk",
    "ron", "dam", "lan", "abd", "ahm", "moh", "zar", "har", "ibr", "fat", "ais", "had",
    "ram", "asi", "naf", "haw", "ruk", "sum", "bil", "san", "dan", "bar", "gar", "she",
    "mam", "kud", "mut", "ras", "sul", "hab", "mur", "mus", "kam", "taf", "yak", "ali",
    "bal", "faw", "wasiu", "tij", "sod", "koy", "yom", "lab", "titi", "yem", "dap", "sew"
  ];

  // 2. Popular first names & gaming handles
  const popularRoots = [
    "ale", "joh", "chr", "dav", "dan", "mic", "rob", "jam", "wil", "ric", "tho", "cha",
    "mat", "ant", "mar", "ste", "pau", "and", "jos", "kev", "bri", "geo", "edw", "tim",
    "jas", "jef", "rya", "jac", "nic", "eri", "jon", "lar", "jus", "sco", "bra", "sam",
    "fra", "ben", "gre", "ray", "pat", "den", "pet", "tyl", "aar", "hen", "dou", "nat",
    "zac", "wal", "kyl", "car", "jer", "rog", "ger", "ter", "sea", "aus", "jes", "don",
    "gab", "isa", "luk", "eth", "mas", "eli", "cal", "con", "dyl", "aid", "hun", "eva",
    "ian", "col", "gra", "max", "nol", "bro", "coo", "bla", "kvn", "sta", "kin", "lor",
    "bos", "dad", "mum", "bab", "gir", "boy", "pri", "que", "ric", "cas", "coi", "mon",
    "gol", "fle", "guc", "ben", "lam", "cry", "dro", "plu", "che", "doc", "ceo", "gov",
    "lio", "tig", "red", "blu", "gre", "yel", "blk", "wht", "lit", "hot", "ice", "fly",
    "sky", "sun", "win", "neo", "pro", "spy", "gun", "gun", "axe", "war", "god", "zen"
  ];

  // 3. Frequent consonant-vowel combinations with letters
  const consonants = ["b", "c", "d", "f", "g", "h", "j", "k", "l", "m", "n", "p", "r", "s", "t", "v", "w", "y", "z"];
  const vowels = ["a", "e", "i", "o", "u"];
  const endCons = ["n", "l", "r", "s", "t", "m", "k", "y"];

  const syllableRoots = [];
  for (const c of consonants) {
    for (const v of vowels) {
      for (const e of endCons) {
        syllableRoots.push(c + v + e);
      }
    }
  }

  // Combine & deduplicate
  const allRoots = Array.from(new Set([...naijaRoots, ...popularRoots, ...syllableRoots]));
  log(`🎯 Total unique search roots compiled: ${allRoots.length}. Running live search sweep...`);

  let count = 0;
  let newFound = 0;

  for (const q of allRoots) {
    count++;
    const prevSize = allMap.size;
    const data = await fetchJson(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`);
    if (data && Array.isArray(data.players)) {
      for (const p of data.players) {
        addContact(p.id, p.name, p.username, `search_${q}`, p.online);
      }
    }
    const diff = allMap.size - prevSize;
    newFound += diff;

    if (count % 25 === 0 || count === allRoots.length) {
      log(`  Progress: ${count}/${allRoots.length} roots queried | Total Contacts: ${allMap.size} (+${newFound} new) | Online: ${onlineMap.size}`);
    }
    await new Promise(r => setTimeout(r, 90));
  }

  // Step 5: Save everything
  log("💾 Step 5/5: Writing expanded database to mega_contacts_list.json and active_online_players.json...");

  const fullList = Array.from(allMap.values());
  const onlineList = Array.from(onlineMap.values());

  fs.writeFileSync("./mega_contacts_list.json", JSON.stringify(fullList, null, 2));
  fs.writeFileSync("./active_online_players.json", JSON.stringify(onlineList, null, 2));

  log(`\n🎉 MASSIVE EXPANSION COMPLETE!`);
  log(`📊 Final Total Unique Contacts: ${fullList.length} (up from 8,808)`);
  log(`🟢 Confirmed Online / Active Players: ${onlineList.length}`);
  log(`✅ Updated: mega_contacts_list.json`);
}

run().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
