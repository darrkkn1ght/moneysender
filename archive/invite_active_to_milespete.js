import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./party_invites_active_state.json";
const LOG_FILE = "./party_invites_active.log";
const SLEEP_MS = 2500;

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + "\n");
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { invited: [] };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendPartyInvite(cookie, userId) {
  try {
    const resp = await fetch("https://lagoslife.app/api/invite", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36"
      },
      body: JSON.stringify({ to: userId })
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  } catch (err) {
    return { status: 0, error: err.message || String(err) };
  }
}

async function main() {
  log("==================================================");
  log("🎉 MILESPETE: INVITING ALL ACTIVE & CHAT PLAYERS TO ONGOING PARTY");
  log("==================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");
  if (!miles) {
    log("❌ Miles Pete account not found in accounts.json!");
    process.exit(1);
  }

  log(`👑 Host: ${miles.name} (@${miles.user}, UID: ${miles.uid})`);

  const candidateMap = new Map();

  function addCandidate(p, source) {
    if (!p) return;
    const id = p.id || p.with;
    if (!id || typeof id !== "string") return;
    const cleanId = id.trim().toLowerCase();
    if (cleanId === miles.uid.toLowerCase()) return; // Don't invite host
    if (!/^[0-9a-f]{20}$/.test(cleanId)) return;

    if (!candidateMap.has(cleanId)) {
      candidateMap.set(cleanId, {
        id: cleanId,
        username: p.username || "",
        name: p.name || p.username || cleanId.slice(0, 8),
        source: source
      });
    }
  }

  // 1. Miles Pete Live Chat Threads (inbox)
  log("\n📨 1/5: Loading all Miles Pete chat threads...");
  try {
    const resp = await fetch("https://lagoslife.app/api/messages", {
      headers: {
        cookie: miles.cookie,
        accept: "application/json",
        "user-agent": "Mozilla/5.0"
      }
    });
    if (resp.ok) {
      const data = await resp.json();
      const threads = data.threads || [];
      log(`   ✅ Found ${threads.length} chat threads in Miles Pete's inbox.`);
      for (const t of threads) {
        addCandidate(t, "miles_chat");
      }
    }
  } catch (e) {
    log(`   ⚠️ Error reading inbox: ${e.message}`);
  }

  // 2. Load active online players from active_online_players.json
  log("\n🟢 2/5: Loading verified online players database...");
  try {
    if (fs.existsSync("./active_online_players.json")) {
      const onlinePlayers = JSON.parse(fs.readFileSync("./active_online_players.json", "utf8"));
      log(`   ✅ Loaded ${onlinePlayers.length} confirmed online players.`);
      for (const p of onlinePlayers) {
        addCandidate(p, "active_online_db");
      }
    }
  } catch (e) {
    log(`   ⚠️ Error reading active_online_players.json: ${e.message}`);
  }

  // 3. Live Map Homes (online & atHome)
  log("\n🏡 3/5: Querying live map homes...");
  try {
    const hRes = await fetch("https://lagoslife.app/api/homes?map=1", {
      headers: { cookie: miles.cookie, accept: "application/json" }
    });
    if (hRes.ok) {
      const hData = await hRes.json();
      const homes = hData.homes || [];
      let onlineHomes = 0;
      for (const h of homes) {
        if (h.online || h.atHome) {
          addCandidate(h, "map_homes_online");
          onlineHomes++;
        }
      }
      log(`   ✅ Extracted ${onlineHomes} online players from 3D map homes.`);
    }
  } catch (e) {
    log(`   ⚠️ Map homes query: ${e.message}`);
  }

  // 4. Live World Roaming Hubs
  log("\n🌍 4/5: Querying live world guests...");
  const zones = ["bananaIsland", "island", "mainland", "lekki", "clubEko", "shrine", "beach", "unilag", "ekoHotels"];
  for (const loc of zones) {
    try {
      const wRes = await fetch("https://lagoslife.app/api/world", {
        method: "POST",
        headers: { cookie: miles.cookie, "content-type": "application/json" },
        body: JSON.stringify({ location: loc })
      });
      if (wRes.ok) {
        const wData = await wRes.json();
        for (const g of (wData.guests || [])) addCandidate(g, `world_${loc}`);
        for (const p of (wData.players || [])) addCandidate(p, `world_${loc}`);
      }
    } catch {}
  }

  // 5. Inboxes of other fleet accounts
  log("\n👥 5/5: Checking inboxes of fleet accounts (Prince David, Mr Who)...");
  for (const acc of accounts) {
    if (acc.user === "milespete" || !acc.cookie) continue;
    try {
      const res = await fetch("https://lagoslife.app/api/messages", {
        headers: { cookie: acc.cookie, accept: "application/json" }
      });
      if (res.ok) {
        const d = await res.json();
        for (const t of (d.threads || [])) {
          if (t.online) addCandidate(t, `fleet_${acc.user}`);
        }
      }
    } catch {}
  }

  const allCandidates = Array.from(candidateMap.values());
  log(`\n==================================================`);
  log(`🎯 Total Unique Candidates to Invite: ${allCandidates.length}`);
  log(`==================================================\n`);

  if (allCandidates.length === 0) {
    log("⚠️ No active players found to invite.");
    return;
  }

  // State tracking (reset session if asked or keep track)
  const state = loadState();
  const invitedSet = new Set(state.invited || []);

  let sentCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < allCandidates.length; i++) {
    const player = allCandidates[i];
    const handle = player.username ? `@${player.username}` : (player.name || player.id);

    if (invitedSet.has(player.id)) {
      skippedCount++;
      continue;
    }

    log(`[${i + 1}/${allCandidates.length}] 💌 Inviting ${handle} (${player.name || "Player"}) [Source: ${player.source}]...`);

    let attempts = 0;
    while (attempts < 3) {
      attempts++;
      const res = await sendPartyInvite(miles.cookie, player.id);

      if (res.status === 200) {
        log(`   ✅ House party invite delivered to ${handle}!`);
        state.invited.push(player.id);
        invitedSet.add(player.id);
        saveState(state);
        sentCount++;
        await sleep(SLEEP_MS);
        break;
      } else if (res.status === 429) {
        const errMsg = res.data?.error || "Rate limited";
        log(`   ⏳ Cooldown (429): ${errMsg}`);

        if (errMsg.includes("just invited") || errMsg.includes("already invited") || errMsg.includes("pending")) {
          log(`   ℹ️ Player already has a pending invite.`);
          state.invited.push(player.id);
          invitedSet.add(player.id);
          saveState(state);
          break;
        }

        const match = errMsg.match(/wait\s+(\d+)\s+minute/i);
        if (match) {
          const waitMins = parseInt(match[1], 10);
          const waitMs = (waitMins * 60 + 5) * 1000;
          log(`   ⏸️ Platform cooldown: waiting ${waitMins} min...`);
          await sleep(waitMs);
          continue;
        } else {
          await sleep(6000);
          break;
        }
      } else {
        const errDetail = res.data?.error || JSON.stringify(res.data || res.error || "unknown error");
        log(`   ⚠️ Invite status ${res.status}: ${errDetail}`);
        state.invited.push(player.id);
        invitedSet.add(player.id);
        saveState(state);
        await sleep(1500);
        break;
      }
    }
  }

  log(`\n==================================================`);
  log(`🎉 INVITATION DISPATCH RUN FINISHED!`);
  log(`   ✅ New Invites Sent: ${sentCount}`);
  log(`   ⏭️ Skipped/Already:  ${skippedCount}`);
  log(`   👥 Total Handled:    ${allCandidates.length}`);
  log(`==================================================\n`);
}

main().catch(err => {
  log("❌ Fatal error: " + (err.stack || err));
  process.exit(1);
});
