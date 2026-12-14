import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./party_airdrop_10b_state.json";
const LOG_FILE = "./party_airdrop_10b.log";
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

// Known guests gathered across all snapshots of the party
const HISTORICAL_GUESTS = [
  { id: "6dc96693740643a1af8e", username: "Jitbelll" },
  { id: "2e93742686b14aa9ba80", username: "munirdecodex" },
  { id: "b574dd6e733445aa9655", username: "dreamboat" },
  { id: "a798d3b0093b4b799484", username: "Jay_macurly" },
  { id: "18ecba7715bd48c99e66", username: "princessstar" },
  { id: "454cb66bfd8e40a79e06", username: "Mr_Handsome" },
  { id: "db8d194a0aa44eeea6c3", username: "Palin_drome" },
  { id: "24874e482f1a42578de2", username: "ramanlee" },
  { id: "701cde51cc244e88b190", username: "yycee23" },
  { id: "97423163eb994d9986e4", username: "austine2354" },
  { id: "bd467c4b2afb47b88680", username: "prettyJoy224" },
  { id: "6dbc3a1922d9425da542", username: "EngSommy" },
  { id: "4db0bc86837448389cc0", username: "prin_emeks" },
  { id: "3fe1d6b285234700888a", username: "Qnikky" },
  { id: "c6b9aa7ae5a94cc9b1c5", username: "El_Professor" },
  { id: "0381d8524ac34fe896c3", username: "AyoMikun" },
  { id: "da7bb0588fc84e03821d", username: "becks_B" },
  { id: "efe5efc7a8634ad09b51", username: "Ajibola7" },
  { id: "d4f4f029cada4f5db096", username: "brunoexcoba" },
  { id: "7c5864419bb544aaae21", username: "realtimmy231" },
  { id: "2a76cbf1a87841b4bb8b", username: "Fargarzin019" },
  { id: "156cda27568c4876b9ec", username: "Annie05" },
  { id: "ff2661e75f2d47ae99e3", username: "physcoqueen001" },
  { id: "9db5c8629d444b00925c", username: "player1976" },
  { id: "22d2d5a9e1f04acea7b9", username: "Nepobabyonred" }
];

async function getLiveRoomAttendees(cookie, hostUid, fleetUids) {
  const map = new Map();
  // seed with historical guests from tonight's party
  for (const g of HISTORICAL_GUESTS) {
    if (!fleetUids.has(g.id)) {
      map.set(g.id, g);
    }
  }

  // fetch latest room messages
  try {
    const res = await fetch(`https://lagoslife.app/api/room?host=${hostUid}&since=0`, {
      headers: {
        "cookie": cookie,
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      }
    });
    if (res.ok) {
      const data = await res.json();
      for (const m of (data.messages || [])) {
        if (m.from && !fleetUids.has(m.from)) {
          if (!map.has(m.from)) {
            map.set(m.from, { id: m.from, username: m.username || "" });
          }
        }
      }
    }
  } catch (e) {
    log("Error checking room messages: " + e.message);
  }

  return [...map.values()];
}

async function main() {
  log("==================================================");
  log("🍸 MILESPETE: 10 BILLION AIRDROP TO ALL PARTY GUESTS");
  log("==================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");
  if (!miles) {
    log("❌ Miles Pete account not found!");
    process.exit(1);
  }

  const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));
  log(`👑 Host: ${miles.name} (Fleet filtered: ${fleetUids.size} accounts)`);

  const attendees = await getLiveRoomAttendees(miles.cookie, miles.uid, fleetUids);
  log(`\n🎉 Total Verified Party Attendees to Airdrop: ${attendees.length} Guests:\n`);
  for (let i = 0; i < attendees.length; i++) {
    const a = attendees[i];
    log(`   ${i + 1}. @${a.username || a.id} (${a.id})`);
  }

  const state = loadState();
  const sentSet = new Set(state.sent || []);

  let successCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < attendees.length; i++) {
    const guest = attendees[i];
    const tag = guest.username ? `@${guest.username}` : guest.id;

    if (sentSet.has(guest.id)) {
      log(`[${i + 1}/${attendees.length}] ⏭️ ${tag} already received 10B in this session. Skipping.`);
      skippedCount++;
      continue;
    }

    log(`\n[${i + 1}/${attendees.length}] 💸 Sending ₦10,000,000,000 (10B) to ${tag} (${guest.id})...`);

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

        // Say in room
        if (guest.username) {
          await roomSay(miles.cookie, miles.uid, `💸 10,000,000,000 sent to @${guest.username}! Cheers! 🥂`);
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
  log(`🎉 AIRDROP COMPLETED!`);
  log(`   ✅ Sent 10B each to: ${successCount} guests`);
  log(`   ⏭️ Already had 10B:  ${skippedCount} guests`);
  log(`   💰 Total Cash Dropped: ₦${(successCount * 10).toLocaleString()} Billion`);
  log(`==================================================\n`);

  await roomSay(miles.cookie, miles.uid, "🎉 10B Airdrop round complete! Thanks for partying at Miles Pete's mansion! 🔥💃🕺");
}

main().catch(err => {
  log("❌ Fatal error: " + (err.stack || err));
  process.exit(1);
});
