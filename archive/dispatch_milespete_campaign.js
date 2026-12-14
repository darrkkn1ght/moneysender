import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./campaign_dispatch_state.json";
const LOG_FILE = "./campaign_dispatch.log";

// Configurable delay between DMs (default 2500ms)
const DELAY_MS = Number(process.env.DELAY_MS) || 2500;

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
  log("📢 MILESPETE CAMPAIGN BROADCASTER");
  log("==================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const milesAccount = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

  if (!milesAccount?.cookie) {
    log("❌ No cookie found for milespete in accounts.json!");
    process.exit(1);
  }

  const cookie = milesAccount.cookie;
  const threads = await getLiveThreads(cookie);

  if (!threads) {
    log("❌ Could not fetch threads. Cookie may be expired.");
    process.exit(1);
  }

  log(`✅ Connected as @milespete. Found ${threads.length} total message threads.`);

  // Filtering options
  const onlyOnline = process.env.ONLY_ONLINE === "1";
  const limit = process.env.LIMIT ? Number(process.env.LIMIT) : null;
  const messageTemplate = process.env.MSG || "hi";

  let targets = [...threads];
  if (onlyOnline) {
    targets = targets.filter(t => t.online);
    log(`🟢 Filter applied: ONLY_ONLINE=1 (${targets.length} online contacts)`);
  } else {
    // Sort online users first
    targets.sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));
  }

  if (limit && limit > 0) {
    targets = targets.slice(0, limit);
    log(`🔢 Limit applied: first ${limit} targets`);
  }

  log(`📋 Targets in dispatch queue: ${targets.length}`);
  log(`💬 Message template: "${messageTemplate}"`);
  log(`⏱️ Pace: ${DELAY_MS / 1000}s between DMs\n`);

  const state = loadState();
  let successCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    const uid = target.id;
    const username = target.username || "unknown";
    const name = target.name || username;

    if (state.sent[uid]) {
      skippedCount++;
      continue;
    }

    // Substitute placeholders {name} and {username}
    const personalizedBody = messageTemplate
      .replace(/{name}/g, name)
      .replace(/{username}/g, username);

    log(`📤 [${i + 1}/${targets.length}] Sending to @${username} (${name})...`);
    const result = await sendDM(cookie, uid, personalizedBody);

    if (result.ok) {
      log(`   ✅ Sent!`);
      state.sent[uid] = {
        at: new Date().toISOString(),
        username,
        name,
        body: personalizedBody
      };
      successCount++;
    } else {
      log(`   ❌ Failed: HTTP ${result.status} ${JSON.stringify(result.data || result.error)}`);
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
  log(`🎉 Broadcast finished! Sent: ${successCount} | Already Sent (Skipped): ${skippedCount} | Total Queue: ${targets.length}`);
  log("==================================================");
}

main().catch(err => {
  log(`❌ Fatal error: ${err.stack || err}`);
});

