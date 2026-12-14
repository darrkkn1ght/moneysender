import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./party_invites_tonight_state.json";
const LOG_FILE = "./party_invites_tonight.log";
const SLEEP_MS = 3500; // 3.5s between invites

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
    return { invited: [], count: 0, startedAt: new Date().toISOString() };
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
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36"
      },
      body: JSON.stringify({ to: userId })
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  } catch (err) {
    return { status: 0, error: err.message || String(err) };
  }
}

async function scanInboxes(accounts) {
  const onlineMap = new Map();
  for (const acc of accounts) {
    if (!acc.cookie) continue;
    try {
      const resp = await fetch("https://lagoslife.app/api/messages", {
        headers: {
          "cookie": acc.cookie,
          "accept": "application/json",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        }
      });
      if (resp.ok) {
        const data = await resp.json();
        for (const t of (data.threads || [])) {
          if (t.id && t.online) {
            onlineMap.set(t.id, {
              id: t.id,
              username: t.username ? `@${t.username.replace(/^@/, '')}` : "",
              name: t.name || t.username || "Player",
              online: true,
              source: `${acc.user}_inbox`
            });
          }
        }
      }
    } catch {}
  }
  return onlineMap;
}

async function main() {
  log("========================================================================");
  log("🎉 MILESPETE VIP HOUSE PARTY: MASS ONLINE INVITATION DISPATCHER");
  log("========================================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete");
  if (!miles || !miles.cookie) {
    log("❌ Miles Pete account or cookie not found!");
    process.exit(1);
  }

  const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));
  log(`👑 Host: @milespete (UID: ${miles.uid})`);

  const candidatesMap = new Map();

  // 1. Scan live inboxes across accounts
  log("📡 Scanning live inboxes of fleet accounts for online users...");
  const inboxOnline = await scanInboxes(accounts);
  for (const [id, user] of inboxOnline) {
    if (!fleetUids.has(id)) {
      candidatesMap.set(id, user);
    }
  }
  log(`   • Found ${candidatesMap.size} online players from active inboxes.`);

  // 2. Scan mega_contacts_list.json
  if (fs.existsSync("./mega_contacts_list.json")) {
    try {
      const mega = JSON.parse(fs.readFileSync("./mega_contacts_list.json", "utf8"));
      let addedFromMega = 0;
      for (const p of mega) {
        if (p.online && p.id && !fleetUids.has(p.id) && !candidatesMap.has(p.id)) {
          candidatesMap.set(p.id, {
            id: p.id,
            username: p.username ? `@${p.username.replace(/^@/, '')}` : "",
            name: p.name || p.username || "Player",
            online: true,
            source: "mega_contacts"
          });
          addedFromMega++;
        }
      }
      log(`   • Added ${addedFromMega} additional online players from mega contacts.`);
    } catch (e) {
      log(`   ⚠️ Error reading mega_contacts_list: ${e.message}`);
    }
  }

  // 3. Scan active_online_players.json
  if (fs.existsSync("./active_online_players.json")) {
    try {
      const activeList = JSON.parse(fs.readFileSync("./active_online_players.json", "utf8"));
      for (const p of activeList) {
        if (p.id && !fleetUids.has(p.id) && !candidatesMap.has(p.id)) {
          candidatesMap.set(p.id, {
            id: p.id,
            username: p.username ? `@${p.username.replace(/^@/, '')}` : "",
            name: p.name || p.username || "Player",
            online: true,
            source: "active_online_players"
          });
        }
      }
    } catch {}
  }

  const onlineQueue = [...candidatesMap.values()];
  log(`\n🟢 Total Confirmed Online Players Queued for Invite: ${onlineQueue.length}`);

  const state = loadState();
  const invitedSet = new Set(state.invited || []);

  let sentCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < onlineQueue.length; i++) {
    const p = onlineQueue[i];
    const handle = p.username || p.name || p.id;

    if (invitedSet.has(p.id)) {
      skippedCount++;
      continue;
    }

    log(`[${i + 1}/${onlineQueue.length}] 💌 Inviting ${handle} (${p.name || p.id}) to MilesPete party...`);

    let attempts = 0;
    while (attempts < 3) {
      attempts++;
      const res = await sendPartyInvite(miles.cookie, p.id);

      if (res.status === 200) {
        log(`   ✅ House party invite delivered to ${handle}!`);
        state.invited.push(p.id);
        state.count = state.invited.length;
        invitedSet.add(p.id);
        saveState(state);
        sentCount++;
        await sleep(SLEEP_MS);
        break;
      } else if (res.status === 429) {
        const errMsg = res.data?.error || res.data?.message || "Rate limit";
        log(`   ⏳ Cooldown notice: ${errMsg}`);

        if (errMsg.includes("already invited") || errMsg.includes("just invited")) {
          log(`   ℹ️ ${handle} already has an active party invitation.`);
          state.invited.push(p.id);
          state.count = state.invited.length;
          invitedSet.add(p.id);
          saveState(state);
          break;
        }

        const match = errMsg.match(/wait\s+(\d+)\s+minute/i);
        if (match) {
          const waitMins = parseInt(match[1], 10);
          log(`   ⏸️ Platform-wide cooldown: waiting ${waitMins} min...`);
          await sleep((waitMins * 60 + 5) * 1000);
          log(`   ▶️ Resuming invitations now!`);
          continue;
        }

        log(`   ⏳ Backing off 10s...`);
        await sleep(10000);
      } else {
        log(`   ❌ Notice (${res.status}): ${JSON.stringify(res.data || res.error)}`);
        break;
      }
    }
  }

  log(`\n🎉 MASS INVITATION RUN COMPLETE!`);
  log(`   • Newly Invited: ${sentCount}`);
  log(`   • Already Invited/Skipped: ${skippedCount}`);
  log(`   • Total Party Invites Active: ${state.count}`);
}

main().catch(err => {
  log(`❌ Fatal error: ${err.message}`);
});
