import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./party_invites_active_state.json";
const LOG_FILE = "./party_invites_active.log";
const SLEEP_MS = 2500; // 2.5s between invites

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

async function fetchOnlineFromInbox(cookie, accName) {
  const list = [];
  try {
    const resp = await fetch("https://lagoslife.app/api/messages", {
      headers: {
        "cookie": cookie,
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      }
    });
    if (resp.ok) {
      const data = await resp.json();
      for (const t of (data.threads || [])) {
        if (t.id) {
          list.push({
            id: t.id,
            username: t.username || "",
            name: t.name || "",
            online: !!t.online,
            source: `${accName}_inbox`
          });
        }
      }
    }
  } catch {}
  return list;
}

async function main() {
  log("==================================================");
  log("🎉 DISPATCHING INVITATIONS TO ALL ACTIVE FRIENDS & ONLINE USERS");
  log("==================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete");
  if (!miles || !miles.cookie) {
    log("❌ Miles Pete account or cookie not found!");
    process.exit(1);
  }

  log(`👑 Party Host: @milespete (${miles.uid})`);

  const candidatesMap = new Map();

  // 1. Gather all inbox contacts across all accounts
  log("📡 Scanning inboxes of all connected accounts...");
  for (const acc of accounts) {
    if (!acc.cookie) continue;
    const inboxContacts = await fetchOnlineFromInbox(acc.cookie, acc.user);
    for (const c of inboxContacts) {
      if (c.id !== miles.uid && !candidatesMap.has(c.id)) {
        candidatesMap.set(c.id, c);
      }
    }
  }
  log(`   • Contacts from inboxes: ${candidatesMap.size}`);

  // 2. Load online players from active_online_players.json if present
  try {
    if (fs.existsSync("./active_online_players.json")) {
      const onlinePlayers = JSON.parse(fs.readFileSync("./active_online_players.json", "utf8"));
      for (const p of onlinePlayers) {
        if (p.id && p.id !== miles.uid && !candidatesMap.has(p.id)) {
          candidatesMap.set(p.id, {
            id: p.id,
            username: p.username || "",
            name: p.name || "",
            online: true,
            source: "active_online_players"
          });
        }
      }
    }
  } catch {}

  // 3. Scan mega_contacts_list.json for online players
  try {
    if (fs.existsSync("./mega_contacts_list.json")) {
      const mega = JSON.parse(fs.readFileSync("./mega_contacts_list.json", "utf8"));
      for (const p of mega) {
        if (p.online && p.id && p.id !== miles.uid && !candidatesMap.has(p.id)) {
          candidatesMap.set(p.id, {
            id: p.id,
            username: p.username || "",
            name: p.name || "",
            online: true,
            source: "mega_contacts_online"
          });
        }
      }
    }
  } catch {}

  // 4. Also fetch active players from party room attendees
  try {
    const roomRes = await fetch(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`, {
      headers: { "cookie": miles.cookie, "user-agent": "Mozilla/5.0" }
    });
    if (roomRes.ok) {
      const roomData = await roomRes.json();
      for (const m of (roomData.messages || [])) {
        if (m.from && m.from !== miles.uid && !candidatesMap.has(m.from)) {
          candidatesMap.set(m.from, {
            id: m.from,
            username: m.username || "",
            name: m.name || m.from,
            online: true,
            source: "room_message"
          });
        }
      }
    }
  } catch {}

  const allCandidates = [...candidatesMap.values()];
  log(`🟢 Total Unique Candidate Recipients Found: ${allCandidates.length}`);

  // Sort: online first, then rest
  allCandidates.sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));

  const state = loadState();
  const invitedSet = new Set(state.invited || []);

  let sentCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < allCandidates.length; i++) {
    const p = allCandidates[i];
    const handle = p.username ? `@${p.username}` : (p.name || p.id);

    if (invitedSet.has(p.id)) {
      skippedCount++;
      continue;
    }

    log(`[${i + 1}/${allCandidates.length}] 💌 Inviting ${handle} (${p.name || p.id}) [Online: ${p.online ? '🟢' : '⚪'}]...`);

    let attempts = 0;
    while (attempts < 3) {
      attempts++;
      const res = await sendPartyInvite(miles.cookie, p.id);

      if (res.status === 200) {
        log(`   ✅ House party invite delivered to ${handle}!`);
        state.invited.push(p.id);
        invitedSet.add(p.id);
        saveState(state);
        sentCount++;
        await sleep(SLEEP_MS);
        break;
      } else if (res.status === 429) {
        const errMsg = res.data?.error || "Rate limited";
        if (errMsg.includes("already invited") || errMsg.includes("just invited")) {
          log(`   ℹ️ ${handle} already has a pending invite.`);
          state.invited.push(p.id);
          invitedSet.add(p.id);
          saveState(state);
          break;
        }

        const match = errMsg.match(/wait\s+(\d+)\s+minute/i);
        if (match) {
          const waitMins = parseInt(match[1], 10);
          log(`   ⏳ Platform cooldown: waiting ${waitMins} min...`);
          await sleep((waitMins * 60 + 5) * 1000);
          continue;
        }

        log(`   ⚠️ Cooldown (429): backing off 15s...`);
        await sleep(15000);
      } else {
        log(`   ⚠️ Failed (${res.status}): ${JSON.stringify(res.data || res.error)}`);
        break;
      }
    }
  }

  log(`🎉 Finished invitation run! Successfully invited: ${sentCount} | Already invited/skipped: ${skippedCount}`);
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
