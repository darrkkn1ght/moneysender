import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./party_airdrop_round2_state.json";
const LOG_FILE = "./party_airdrop_round2.log";
const AMOUNT = 10_000_000_000; // 10 Billion Naira
const DELAY_MS = 25_000;        // 25s between transfers to stay under rate limits
const RETRY_DELAY_MS = 6_000;
const PIN = "4343";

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
    return { sent: [] };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function roomSay(cookie, hostUid, text) {
  try {
    await fetch("https://lagoslife.app/api/room", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ host: hostUid, text })
    });
  } catch (e) {
    log("Room chat error: " + e.message);
  }
}

async function sendMoney(cookie, targetId, amount) {
  const idempotencyKey = crypto.randomUUID();
  try {
    const resp = await fetch("https://lagoslife.app/api/send", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "idempotency-key": idempotencyKey,
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ to: targetId, amount, pin: PIN })
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  } catch (err) {
    return { status: 0, error: err.message || String(err) };
  }
}

async function getCurrentlyActivePartyGuests(cookie, hostUid, fleetUids) {
  const activeMap = new Map();

  try {
    const res = await fetch(`https://lagoslife.app/api/room?host=${hostUid}&since=0`, {
      headers: {
        "cookie": cookie,
        "accept": "application/json",
        "user-agent": "Mozilla/5.0"
      }
    });
    if (res.ok) {
      const data = await res.json();
      const msgs = data.messages || [];
      // Traverse from newest to oldest
      for (let i = msgs.length - 1; i >= 0; i--) {
        const m = msgs[i];
        if (m.from && !fleetUids.has(m.from)) {
          if (!activeMap.has(m.from)) {
            activeMap.set(m.from, {
              id: m.from,
              username: m.username || "",
              lastMsg: m.text || "",
              at: m.at || 0
            });
          }
        }
      }
    }
  } catch (e) {
    log("Error checking room messages: " + e.message);
  }

  // Also check home occupants
  try {
    const resHome = await fetch(`https://lagoslife.app/api/homes/${hostUid}`, {
      headers: {
        "cookie": cookie,
        "accept": "application/json",
        "user-agent": "Mozilla/5.0"
      }
    });
    if (resHome.ok) {
      const homeData = await resHome.json();
      for (const g of (homeData.guests || [])) {
        const gid = g.id || g.uid || g;
        if (gid && typeof gid === "string" && !fleetUids.has(gid)) {
          if (!activeMap.has(gid)) {
            activeMap.set(gid, {
              id: gid,
              username: g.username || "",
              lastMsg: "[In Mansion]",
              at: Date.now()
            });
          }
        }
      }
    }
  } catch (e) {}

  return [...activeMap.values()];
}

async function main() {
  log("==================================================");
  log("🍸 MILESPETE: ROUND 2 AIRDROP (10B TO ACTIVE & NEW GUESTS)");
  log("==================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");
  if (!miles) {
    log("❌ Miles Pete account not found!");
    process.exit(1);
  }

  const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));
  log(`👑 Host: ${miles.name} (Fleet filtered: ${fleetUids.size} accounts)`);

  const attendees = await getCurrentlyActivePartyGuests(miles.cookie, miles.uid, fleetUids);
  log(`\n🎉 Found ${attendees.length} Guests Actively Still in Party / Newly Arrived:\n`);
  for (let i = 0; i < attendees.length; i++) {
    const a = attendees[i];
    log(`   ${i + 1}. @${a.username || a.id} (${a.id}) - "${a.lastMsg.substring(0, 35)}"`);
  }

  if (attendees.length === 0) {
    log("⚠️ No active attendees detected.");
    return;
  }

  const state = loadState();
  const sentSet = new Set(state.sent || []);

  // Announce Round 2 in room
  log("\n📣 Announcing Round 2 in party room chat...");
  await roomSay(miles.cookie, miles.uid, "🍾🥂 ROUND 2 IS ON! Sending another 10 BILLION to everyone still partying with Miles Pete! 💸 Enjoy!");
  await sleep(2000);

  let successCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < attendees.length; i++) {
    const guest = attendees[i];
    const tag = guest.username ? `@${guest.username}` : guest.id;

    if (sentSet.has(guest.id)) {
      log(`[${i + 1}/${attendees.length}] ⏭️ ${tag} already received 10B in Round 2. Skipping.`);
      skippedCount++;
      continue;
    }

    log(`\n[${i + 1}/${attendees.length}] 💸 [Round 2] Sending ₦10,000,000,000 (10B) to ${tag} (${guest.id})...`);

    let attempts = 0;
    while (attempts < 5) {
      attempts++;
      const res = await sendMoney(miles.cookie, guest.id, AMOUNT);

      if (res.status === 200) {
        log(`   ✅ 10.00B DELIVERED to ${tag}! (TX ID: ${res.data?.id || "ok"})`);
        state.sent.push(guest.id);
        sentSet.add(guest.id);
        saveState(state);
        successCount++;

        // Shout out in room
        if (guest.username) {
          await roomSay(miles.cookie, miles.uid, `💸 10B sent to @${guest.username}! Keep the party going! 🥂`);
        }

        if (i < attendees.length - 1) {
          log(`   ⏳ Waiting ${DELAY_MS / 1000}s before next transfer...`);
          await sleep(DELAY_MS);
        }
        break;
      } else if (res.status === 429) {
        log(`   ⏳ Rate limit (429). Retrying in ${RETRY_DELAY_MS / 1000}s...`);
        await sleep(RETRY_DELAY_MS);
      } else {
        const err = res.data?.error || JSON.stringify(res.data || res.error || "failed");
        log(`   ⚠️ Failed (${res.status}): ${err}`);
        if (res.status === 400 || res.status === 404) {
          log(`   ⏭️ Skipping unsendable recipient ${tag}`);
          state.sent.push(guest.id);
          sentSet.add(guest.id);
          saveState(state);
          break;
        }
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  log(`\n==================================================`);
  log(`🎉 ROUND 2 AIRDROP COMPLETED!`);
  log(`   ✅ Sent 10B each to: ${successCount} guests`);
  log(`   ⏭️ Already had Round 2: ${skippedCount} guests`);
  log(`   💰 Total Cash Dropped: ₦${(successCount * 10).toLocaleString()} Billion`);
  log(`==================================================\n`);

  await roomSay(miles.cookie, miles.uid, "🎉 Round 2 complete! Big love to all loyal party people at Miles Pete's mansion! 🔥💃🕺");
}

main().catch(err => {
  log("❌ Fatal error: " + (err.stack || err));
  process.exit(1);
});
