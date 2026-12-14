import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const SNAPSHOT_FILE = "./scratch_miles_messages.json";
const STATE_FILE = "./test_send_10_state.json";
const LOG_FILE = "./test_send_10.log";
const DELAY_MS = 2500;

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
    return { sent: {}, failed: {} };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendDM(cookie, toUid, text) {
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
      body: JSON.stringify({ to: toUid, body: text })
    });

    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function getLiveThreads(cookie) {
  try {
    const res = await fetch("https://lagoslife.app/api/messages", {
      headers: {
        "cookie": cookie,
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "referer": "https://lagoslife.app/messages"
      }
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.threads || [];
  } catch {
    return null;
  }
}

async function main() {
  log("==================================================");
  log("🚀 MILESPETE: TEST SEND 10 ACTIVE CONTACTS");
  log("==================================================");

  // 1. Get Cookie (check env or accounts.json)
  let cookie = process.env.COOKIE;
  let milesAccount = null;

  try {
    const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
    milesAccount = accounts.find(a => a.user === "milespete" || a.id === "acc_1");
    if (!cookie && milesAccount) {
      cookie = milesAccount.cookie;
    }
  } catch {}

  if (!cookie) {
    log("❌ No cookie found! Please provide a cookie in accounts.json or pass COOKIE='...'");
    process.exit(1);
  }

  // 2. Test cookie validity
  log("🔐 Verifying session cookie for @milespete...");
  let threads = await getLiveThreads(cookie);

  if (!threads) {
    log("❌ Session cookie is EXPIRED (401 Please log in).");
    log("👉 Please copy your latest cookie from the browser (document.cookie on lagoslife.app) and update accounts.json or pass COOKIE='...'");
    process.exit(1);
  }

  log(`✅ Session active! Found ${threads.length} total message threads.`);

  // 3. Find active/online players
  let activeCandidates = threads.filter(t => t.online);
  log(`🟢 Found ${activeCandidates.length} currently ONLINE contacts in inbox.`);

  if (activeCandidates.length === 0) {
    // If no one is explicitly flagged online right now, take the most recent 10 active threads
    log("ℹ️ No contacts currently flagged online, taking the 10 most recent active threads.");
    activeCandidates = threads.slice(0, 10);
  }

  // Target exactly 10
  const targets = activeCandidates.slice(0, 10);
  const messageText = process.env.MSG || "hi";

  log(`🎯 Queued 10 recipients to receive message: "${messageText}"\n`);

  const state = loadState();
  let successCount = 0;

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    const uid = target.id;
    const username = target.username || "unknown";
    const name = target.name || username;

    if (state.sent[uid]) {
      log(`⏩ [${i + 1}/10] Already sent to @${username} (${name}). Skipping.`);
      continue;
    }

    log(`📤 [${i + 1}/10] Sending to @${username} (${name}) [${uid}]...`);
    const result = await sendDM(cookie, uid, messageText);

    if (result.ok) {
      log(`   ✅ Sent successfully to @${username}!`);
      state.sent[uid] = {
        at: new Date().toISOString(),
        username,
        name,
        body: messageText
      };
      successCount++;
    } else {
      log(`   ❌ Failed to send to @${username}: HTTP ${result.status} ${JSON.stringify(result.data || result.error)}`);
      state.failed[uid] = {
        at: new Date().toISOString(),
        username,
        error: result.error || result.data
      };
    }

    saveState(state);

    if (i < targets.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  log("\n==================================================");
  log(`🎉 Completed! Successfully messaged ${successCount}/${targets.length} test contacts.`);
  log("==================================================");
}

main().catch(err => {
  log(`❌ Fatal error: ${err.stack || err}`);
});

