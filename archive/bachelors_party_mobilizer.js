import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./bachelors_party_mobilizer_state.json";
const LOG_FILE = "./bachelors_party_mobilizer.log";

const INVITE_DELAY_MS = 3000;
const MSG_DELAY_MS = 2500;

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
    return {
      invited: {},
      messaged: {},
      inviteLimitReached: false,
      lastRun: null
    };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendPartyInvite(cookie, userId) {
  try {
    const res = await fetch("https://lagoslife.app/api/invite", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
        "referer": "https://lagoslife.app/home"
      },
      body: JSON.stringify({ to: userId })
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function sendDM(cookie, userId, body) {
  try {
    const res = await fetch("https://lagoslife.app/api/messages", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
        "referer": "https://lagoslife.app/messages"
      },
      body: JSON.stringify({ to: userId, body })
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function getContacts(cookie) {
  try {
    const res = await fetch("https://lagoslife.app/api/messages", {
      headers: {
        "cookie": cookie,
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "referer": "https://lagoslife.app/messages"
      }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.threads || [];
  } catch {
    return [];
  }
}

async function main() {
  log("========================================================================");
  log("🍾 MILESPETE: BACHELOR'S PARTY MOBILIZER (INVITE TO MAX -> MESSAGE ALL)");
  log("========================================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

  if (!miles || !miles.cookie) {
    log("❌ Miles Pete account or cookie not found!");
    process.exit(1);
  }

  const cookie = miles.cookie;
  const state = loadState();
  state.lastRun = new Date().toISOString();

  // 1. Gather all contacts
  log("📡 Fetching live contacts from @milespete's inbox...");
  const threads = await getContacts(cookie);

  if (threads.length === 0) {
    log("❌ No contacts found or cookie expired.");
    process.exit(1);
  }

  // Sort so online players are first
  const sortedCandidates = [...threads].sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));
  const onlineCount = threads.filter(t => t.online).length;

  log(`✅ Loaded ${threads.length} contacts (${onlineCount} currently ONLINE)!\n`);

  // ============================================================================
  // PHASE 1: INVITE TO THE MAX
  // ============================================================================
  log("------------------------------------------------------------------------");
  log("💌 PHASE 1: SENDING IN-GAME PARTY INVITES (UNTIL LIMIT REACHED)");
  log("------------------------------------------------------------------------");

  let newlyInvited = 0;
  let inviteCapHit = false;

  for (let i = 0; i < sortedCandidates.length; i++) {
    const p = sortedCandidates[i];
    const uid = p.id;
    const name = p.name || p.username || uid;
    const username = p.username ? `@${p.username}` : "";
    const isOnline = p.online ? "🟢 ONLINE" : "⚪ Offline";

    if (state.invited[uid]) {
      continue;
    }

    log(`[${i + 1}/${sortedCandidates.length}] 💌 Inviting ${username} (${name}) [${isOnline}]...`);
    const res = await sendPartyInvite(cookie, uid);

    if (res.ok) {
      log(`   ✅ Invite sent successfully!`);
      state.invited[uid] = { at: new Date().toISOString(), username, name, ok: true };
      newlyInvited++;
      saveState(state);
      await sleep(INVITE_DELAY_MS);
    } else {
      const errMsg = res.data?.error || res.data?.message || `HTTP ${res.status}`;
      log(`   ⚠️ Invite not sent: ${errMsg}`);

      if (errMsg.toLowerCase().includes("already invited") || errMsg.toLowerCase().includes("just invited")) {
        state.invited[uid] = { at: new Date().toISOString(), username, name, alreadyInvited: true };
        saveState(state);
        continue;
      }

      // Check if limit or cap hit
      if (res.status === 429 || errMsg.toLowerCase().includes("limit") || errMsg.toLowerCase().includes("wait") || errMsg.toLowerCase().includes("max")) {
        log(`\n🛑 INVITE CAP / RATE LIMIT REACHED! (${errMsg})`);
        inviteCapHit = true;
        state.inviteLimitReached = true;
        saveState(state);
        break;
      }

      state.invited[uid] = { at: new Date().toISOString(), username, name, ok: false, error: errMsg };
      saveState(state);
    }
  }

  log(`\n🎉 Phase 1 finished! Total invites sent this session: ${newlyInvited}`);
  log(`Total players with invite recorded: ${Object.keys(state.invited).length}`);

  // ============================================================================
  // PHASE 2: DIRECT MESSAGES FOR MAXIMUM ATTENDANCE
  // ============================================================================
  log("\n------------------------------------------------------------------------");
  log("💬 PHASE 2: DIRECT MESSAGE BROADCAST (ALL ONLINE & CONTACTS)");
  log("------------------------------------------------------------------------");

  const messageTemplate = process.env.MSG || 
    "Hey {name}! My Bachelor's Party is LIVE right now at Banana Island (House)! 🍾🎉 Come through, let's turn up! 🥂";

  log(`Template: "${messageTemplate}"\n`);

  let newlyMessaged = 0;
  let skippedMessaged = 0;

  for (let i = 0; i < sortedCandidates.length; i++) {
    const p = sortedCandidates[i];
    const uid = p.id;
    const name = p.name || p.username || "friend";
    const username = p.username ? `@${p.username}` : "";
    const isOnline = p.online ? "🟢 ONLINE" : "⚪ Offline";

    if (state.messaged[uid]) {
      skippedMessaged++;
      continue;
    }

    const body = messageTemplate.replace(/{name}/g, name).replace(/{username}/g, p.username || name);

    log(`[${i + 1}/${sortedCandidates.length}] 📤 DMing ${username} (${name}) [${isOnline}]...`);
    const res = await sendDM(cookie, uid, body);

    if (res.ok) {
      log(`   ✅ DM delivered!`);
      state.messaged[uid] = { at: new Date().toISOString(), username, name, body };
      newlyMessaged++;
      saveState(state);
      await sleep(MSG_DELAY_MS);
    } else {
      const errMsg = res.data?.error || `HTTP ${res.status}`;
      log(`   ⚠️ DM failed: ${errMsg}`);
      if (res.status === 429) {
        log(`   ⏳ Cooldown encountered on DMs, pausing 10s...`);
        await sleep(10000);
      }
    }
  }

  log("\n========================================================================");
  log(`🎊 MOBILIZATION COMPLETE!`);
  log(`   • In-game Invites sent: ${newlyInvited}`);
  log(`   • DMs delivered: ${newlyMessaged}`);
  log(`   • Skipped (Already DMed): ${skippedMessaged}`);
  log(`   • Total contacts reached: ${Object.keys(state.messaged).length}`);
  log("========================================================================");
}

main().catch(err => {
  log(`❌ Fatal error: ${err.stack || err}`);
});

