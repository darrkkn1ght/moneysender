import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const TARGETS_FILE = "./active_online_players.json";
const STATE_FILE = "./promo_1t_broadcast_state.json";
const LOG_FILE = "./promo_1t_broadcast.log";

// Message content
const MESSAGE_BODY = "Yo! Quick promo tonight: Selling ₦1 Trillion in-game cash for ₦5k only 🔥 Reply to this message right now if you want it!";

// 3.5s delay between messages to respect rate limits
const DELAY_MS = 3500;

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
    return { sent: {}, failed: {}, count: 0 };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendMessage(cookie, targetId, body) {
  try {
    const res = await fetch("https://lagoslife.app/api/messages", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ to: targetId, body })
    });

    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function main() {
  fs.writeFileSync(LOG_FILE, `=== ₦1T PROMO BROADCAST FROM @blaqsebastian ===\n`);
  log("🚀 Initializing Broadcast Campaign from @blaqsebastian...");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const blaq = accounts.find(a => a.user === "blaqsebastian");

  if (!blaq || !blaq.cookie) {
    log("❌ BlaqSebastian account not found or cookie missing!");
    process.exit(1);
  }

  // Load online targets
  const onlinePlayers = JSON.parse(fs.readFileSync(TARGETS_FILE, "utf8"));
  
  // Own fleet IDs to ignore
  const ownUids = new Set(accounts.map(a => a.uid.toLowerCase()));

  // Filter valid targets
  const targets = onlinePlayers.filter(p => {
    if (!p.id) return false;
    const cleanId = p.id.trim().toLowerCase();
    return !ownUids.has(cleanId);
  });

  log(`👥 Loaded ${targets.length} confirmed active/online player targets.`);
  log(`💬 Message: "${MESSAGE_BODY}"`);
  log(`⏱️ Interval: ${DELAY_MS / 1000}s per recipient.`);

  const state = loadState();

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    const targetId = target.id.trim().toLowerCase();
    const handle = target.username ? `@${target.username}` : (target.name || targetId);

    // Skip if already messaged
    if (state.sent[targetId]) {
      continue;
    }

    log(`[${i + 1}/${targets.length}] Sending to ${handle} (${targetId})...`);

    const res = await sendMessage(blaq.cookie, targetId, MESSAGE_BODY);

    if (res.ok) {
      state.sent[targetId] = {
        sentAt: new Date().toISOString(),
        username: target.username || null,
        name: target.name || null,
        msgId: res.data?.id || null
      };
      state.count = (state.count || 0) + 1;
      saveState(state);

      log(`  ✅ Sent successfully to ${handle} (Total sent: ${state.count})`);
      await sleep(DELAY_MS);
    } else if (res.status === 429) {
      log(`  ⚠️ Rate limit (429) hit. Pausing for 20s...`);
      await sleep(20000);
      // Decrement i to retry this target
      i--;
    } else if (res.status === 401) {
      log(`  🚨 Session expired (401)! Halting campaign.`);
      break;
    } else {
      log(`  ⚠️ Failed (Status ${res.status}): ${JSON.stringify(res.data || res.error)}`);
      state.failed[targetId] = {
        failedAt: new Date().toISOString(),
        status: res.status,
        error: res.data || res.error
      };
      saveState(state);
      await sleep(DELAY_MS);
    }
  }

  log(`\n🎉 BROADCAST FINISHED!`);
  log(`📊 Total Messages Sent: ${state.count}`);
}

main().catch(e => {
  log(`❌ Fatal error: ${e.message}`);
});
