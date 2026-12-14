import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";
const HISTORY_FILE = "./sent_icebreakers_history.json";

function loadAccounts() {
  try {
    return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  } catch {
    return [];
  }
}

function loadHistory() {
  try {
    return JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"));
  } catch {
    return { sent: {}, replies: {} };
  }
}

function saveHistory(history) {
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
  } catch (err) {
    console.error("Failed to save history:", err.message);
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Curated playful, smooth, and respectful LagosLife icebreaker messages
const ICEBREAKERS = [
  "Omo, who styled this avatar? Easily the cleanest drip in Lagos Life right now 🔥",
  "Quick question: If you could buy any mansion or luxury car in Lagos Life right now, what would it be? 🏎️✨",
  "Hey {name}! Just spotted you active in the city, had to say hello 💫 How’s your Lagos hustle going?",
  "Real talk, how much did that hair and outfit cost in coins? Looking expensive! ✨",
  "Billionaire club checking in 🥂 Are you chilling at Quilox tonight or making moves in Banana Island?",
  "Hey {name}! Hope NEPA isn't stressing your generator on here today 😂 How are you enjoying the game?",
  "Your avatar is 10/10 honestly. What venue or spot do you usually hang out at on here? 💃"
];

function getRandomIcebreaker(name) {
  const cleanName = (name || "there").trim().split(" ")[0]; // First name only
  const tmpl = ICEBREAKERS[Math.floor(Math.random() * ICEBREAKERS.length)];
  return tmpl.replace(/{name}/g, cleanName);
}

async function fetchGirls(cookie) {
  const map = new Map();
  const headers = {
    cookie,
    accept: "application/json",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
  };

  // 1. Live Players Directory
  try {
    const res = await fetch("https://lagoslife.app/api/players", { headers });
    if (res.ok) {
      const data = await res.json();
      for (const p of (data.players || [])) {
        if (p.id && p.look && p.look.body === "f") {
          map.set(p.id, {
            id: p.id,
            name: p.name || p.username || "Player",
            username: p.username || "",
            online: true,
            hair: p.look.hair || "default",
            bag: p.look.bag || "none",
            source: "live_players"
          });
        }
      }
    }
  } catch (e) {
    console.error("Error fetching live players:", e.message);
  }

  // 2. Existing Inbox threads with female avatars
  try {
    const res = await fetch("https://lagoslife.app/api/messages", { headers });
    if (res.ok) {
      const data = await res.json();
      for (const t of (data.threads || [])) {
        if (t.id && t.look && t.look.body === "f") {
          if (!map.has(t.id)) {
            map.set(t.id, {
              id: t.id,
              name: t.name || t.username || "Player",
              username: t.username || "",
              online: !!t.online,
              hair: t.look.hair || "default",
              bag: t.look.bag || "none",
              source: "inbox_thread"
            });
          } else if (t.online) {
            map.get(t.id).online = true;
          }
        }
      }
    }
  } catch (e) {
    console.error("Error fetching inbox threads:", e.message);
  }

  // 3. Hotspots / Venues
  const venues = ["bananaIsland", "lekki", "clubEko", "beach", "ekoHotels", "unilag", "island"];
  for (const v of venues) {
    try {
      const res = await fetch("https://lagoslife.app/api/world", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ location: v })
      });
      if (res.ok) {
        const d = await res.json();
        for (const g of [...(d.guests || []), ...(d.players || [])]) {
          if (g.id && g.look && g.look.body === "f") {
            if (!map.has(g.id)) {
              map.set(g.id, {
                id: g.id,
                name: g.name || g.username || "Player",
                username: g.username || "",
                online: true,
                hair: g.look.hair || "default",
                bag: g.look.bag || "none",
                source: `venue_${v}`
              });
            }
          }
        }
      }
    } catch {}
    await sleep(150);
  }

  const list = [...map.values()];
  list.sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));
  return list;
}

async function sendMessage(cookie, toUserId, text) {
  try {
    const res = await fetch("https://lagoslife.app/api/messages", {
      method: "POST",
      headers: {
        cookie,
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ to: toUserId, body: text })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  }
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes("--dry-run");
  const limitArg = args.find(a => a.startsWith("--limit="));
  const limit = limitArg ? parseInt(limitArg.split("=")[1], 10) : 10;
  const senderUser = process.env.SENDER || "milespete";

  const accounts = loadAccounts();
  const sender = accounts.find(a => a.user.toLowerCase() === senderUser.toLowerCase()) || accounts[0];

  if (!sender) {
    console.error("❌ No sender account found in data/accounts.json!");
    process.exit(1);
  }

  console.log("=========================================================");
  console.log(`   ✨ LAGOSLIFE AUTOMATED ICEBREAKER SENDER FOR GIRLS ✨`);
  console.log("=========================================================");
  console.log(`👤 Active Sender: ${sender.name} (@${sender.user})`);
  console.log(`🎯 Mode: ${isDryRun ? "🧪 DRY RUN (Preview only)" : "🚀 LIVE SEND"}`);
  console.log(`📊 Target Limit: ${limit}`);
  console.log("---------------------------------------------------------\n");

  console.log("🔍 Scanning for confirmed female players (look.body === 'f')...");
  const girls = await fetchGirls(sender.cookie);
  const onlineCount = girls.filter(g => g.online).length;

  console.log(`\n🎉 Found ${girls.length} verified female players (${onlineCount} currently 🟢 ONLINE)!\n`);

  const history = loadHistory();
  let sentCount = 0;

  for (const girl of girls) {
    if (sentCount >= limit) break;

    // Skip if already contacted
    if (history.sent[girl.id]) {
      console.log(`⏩ [Skipping] @${girl.username || girl.name} (already messaged on ${new Date(history.sent[girl.id].at).toLocaleDateString()})`);
      continue;
    }

    const icebreaker = getRandomIcebreaker(girl.name);
    const statusTag = girl.online ? "🟢 ONLINE" : "⚪ offline";

    console.log(`💬 Target #${sentCount + 1}: ${girl.name} (@${girl.username}) [${statusTag}]`);
    console.log(`   Style: Hair=${girl.hair}, Bag=${girl.bag} (Source: ${girl.source})`);
    console.log(`   Message: "${icebreaker}"`);

    if (isDryRun) {
      console.log(`   [DRY RUN] Would send message now.\n`);
      sentCount++;
      continue;
    }

    // Live send
    console.log(`   Sending...`);
    const res = await sendMessage(sender.cookie, girl.id, icebreaker);

    if (res.ok) {
      console.log(`   ✅ Sent successfully!`);
      history.sent[girl.id] = {
        name: girl.name,
        username: girl.username,
        message: icebreaker,
        at: Date.now(),
        from: sender.user
      };
      saveHistory(history);
      sentCount++;
      // Safe cooldown between direct messages to prevent spam flag
      const delay = 4000 + Math.floor(Math.random() * 2000); // 4-6s
      console.log(`   ⏳ Cooldown ${delay / 1000}s...\n`);
      await sleep(delay);
    } else {
      console.log(`   ❌ Failed with status ${res.status}:`, res.data || res.error);
      if (res.status === 429) {
        console.log(`   ⚠️ Rate limit reached. Backing off 20s...`);
        await sleep(20000);
      } else {
        await sleep(3000);
      }
    }
  }

  console.log("=========================================================");
  console.log(`🏁 Complete! Processed ${sentCount} icebreakers.`);
  console.log(`📜 History saved in ${HISTORY_FILE}`);
  console.log("=========================================================");
}

main().catch(console.error);
