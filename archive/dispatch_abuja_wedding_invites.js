import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./wedding_abuja_dispatch_state.json";
const LOG_FILE = "./wedding_abuja_dispatch.log";

const INVITE_CODE = "T4XG5NDR";
const DELAY_MS = 2200; // 2.2s safe pacing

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
    return { invited: {}, messaged: {}, errors: {} };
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
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ to: userId })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, error: err.message };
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
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "referer": "https://lagoslife.app/messages"
      },
      body: JSON.stringify({ to: userId, body })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function getLiveInbox(cookie) {
  try {
    const res = await fetch("https://lagoslife.app/api/messages", {
      headers: { cookie, accept: "application/json", "user-agent": "Mozilla/5.0" }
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
  log("💍 MILESPETE: ABUJA WEDDING S&M’26 MOBILIZATION DISPATCHER");
  log(`🎯 Event Code: ${INVITE_CODE} | Destination: Abuja (Wuse 2)`);
  log("========================================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

  if (!miles || !miles.cookie) {
    log("❌ Miles Pete account or cookie not found!");
    process.exit(1);
  }

  const cookie = miles.cookie;
  const state = loadState();

  // 1. Gather live inbox
  log("📡 Scanning live inbox for active & online contacts...");
  const liveThreads = await getLiveInbox(cookie);
  const candidateMap = new Map();

  function addCandidate(id, username, name, online, source) {
    if (!id || typeof id !== "string") return;
    id = id.trim().toLowerCase();
    if (id === miles.uid.toLowerCase()) return;
    if (!/^[0-9a-f]{20}$/.test(id)) return;

    if (!candidateMap.has(id)) {
      candidateMap.set(id, { id, username: username || "", name: name || username || "", online: !!online, source });
    } else if (online) {
      candidateMap.get(id).online = true;
    }
  }

  liveThreads.forEach(t => addCandidate(t.id, t.username, t.name, t.online, "inbox_live"));

  // 2. Add contacts from files & history
  const fileSources = ["recipients_to_message.json", "all_contacts_combined.json", "scratch_miles_messages.json"];
  for (const f of fileSources) {
    if (fs.existsSync(f)) {
      try {
        const d = JSON.parse(fs.readFileSync(f, "utf8"));
        const list = Array.isArray(d) ? d : (d.threads || []);
        list.forEach(i => addCandidate(i.id, i.username, i.name, i.online, f));
      } catch {}
    }
  }

  // 3. Add ledger recipients
  if (fs.existsSync("./data/ledger.json")) {
    try {
      const ledger = JSON.parse(fs.readFileSync("./data/ledger.json", "utf8"));
      ledger.forEach(entry => {
        if (entry.recipientId) addCandidate(entry.recipientId, entry.recipientUser, entry.recipientUser, false, "ledger");
      });
    } catch {}
  }

  // 4. Add past transfer balances
  fs.readdirSync(".").filter(f => f.startsWith("balances_miles_to_")).forEach(f => {
    try {
      const d = JSON.parse(fs.readFileSync(f, "utf8"));
      const r = d.targetUid || d.recipientId || d.to;
      if (r) addCandidate(r, "", "", false, f);
    } catch {}
  });

  const allTargets = [...candidateMap.values()];
  // Sort so online players are contacted first!
  allTargets.sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));

  const onlineCount = allTargets.filter(t => t.online).length;
  log(`📋 Total compiled targets: ${allTargets.length} (${onlineCount} currently ONLINE!)\n`);

  const MESSAGE_TEMPLATE = "Hey {name}! The wedding S&M’26 🤭❤️ is LIVE right now in Abuja (Wuse 2)! 🍾🎉 Invite code: " + INVITE_CODE + ". Pull up, let's celebrate together! 🥂👰🏾🤵🏾";

  let dmsSent = 0;
  let invitesSent = 0;
  let skipped = 0;

  for (let i = 0; i < allTargets.length; i++) {
    const t = allTargets[i];
    const uid = t.id;
    const name = t.name || t.username || "friend";
    const username = t.username ? `@${t.username}` : "";
    const statusText = t.online ? "🟢 ONLINE" : "⚪ offline";

    if (state.messaged[uid]) {
      skipped++;
      continue;
    }

    const body = MESSAGE_TEMPLATE.replace(/{name}/g, name).replace(/{username}/g, t.username || name);

    log(`[${i + 1}/${allTargets.length}] 🚀 Dispatching to ${username} (${name}) [${statusText}]...`);

    // In-game invite (best-effort)
    if (!state.invited[uid]) {
      const invRes = await sendPartyInvite(cookie, uid);
      if (invRes.ok) {
        state.invited[uid] = { at: new Date().toISOString(), ok: true };
        invitesSent++;
      } else {
        state.invited[uid] = { at: new Date().toISOString(), ok: false, error: invRes.data?.error || invRes.status };
      }
    }

    // Direct Message
    const dmRes = await sendDM(cookie, uid, body);
    if (dmRes.ok) {
      log(`   ✅ DM delivered to ${username || uid}!`);
      state.messaged[uid] = { at: new Date().toISOString(), username, name, body };
      dmsSent++;
      saveState(state);
      await sleep(DELAY_MS);
    } else {
      const errMsg = dmRes.data?.error || `HTTP ${dmRes.status}`;
      log(`   ⚠️ DM failed: ${errMsg}`);
      state.errors[uid] = { at: new Date().toISOString(), error: errMsg };
      saveState(state);

      if (dmRes.status === 429) {
        log(`   ⏳ Cooldown hit. Sleeping 12s before continuing...`);
        await sleep(12000);
      } else {
        await sleep(1000);
      }
    }
  }

  log("\n========================================================================");
  log(`🎉 CAMPAIGN DISPATCH COMPLETE!`);
  log(`   • DMs delivered: ${dmsSent}`);
  log(`   • Invites sent: ${invitesSent}`);
  log(`   • Already contacted (skipped): ${skipped}`);
  log(`   • Total reached: ${Object.keys(state.messaged).length}`);
  log("========================================================================");
}

main().catch(err => {
  log(`❌ Fatal dispatch error: ${err.stack || err}`);
});

