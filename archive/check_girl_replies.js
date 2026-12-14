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
    return { sent: {} };
  }
}

async function main() {
  const accounts = loadAccounts();
  const miles = accounts.find(a => a.user === "milespete") || accounts[0];
  const history = loadHistory();

  console.log("=========================================================");
  console.log("   📬 CHECKING INBOX FOR REPLIES FROM ICEBREAKERS       ");
  console.log("=========================================================");

  try {
    const res = await fetch("https://lagoslife.app/api/messages", {
      headers: {
        cookie: miles.cookie,
        accept: "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      }
    });

    if (!res.ok) {
      console.log(`Failed to fetch inbox: HTTP ${res.status}`);
      return;
    }

    const data = await res.json();
    const threads = data.threads || [];
    let repliesFound = 0;

    for (const t of threads) {
      const sentRecord = history.sent[t.id];
      // Check if we sent an icebreaker to this user
      if (sentRecord) {
        // If last message in thread is from them or unread > 0
        const isFromThem = t.lastSenderId !== miles.uid;
        console.log(`\n💌 Thread with ${t.name} (@${t.username}) [${t.online ? "🟢 ONLINE" : "⚪ offline"}]:`);
        console.log(`   Our Icebreaker: "${sentRecord.message}"`);
        console.log(`   Latest In-Game Message: "${t.lastMessage || t.snippet || "(No preview)"}"`);
        console.log(`   Unread: ${t.unread ? `🔔 ${t.unread} new message(s)` : "read"}`);
        repliesFound++;
      }
    }

    if (repliesFound === 0) {
      console.log("\nNo replies yet to recorded icebreaker targets. Check back shortly!");
    } else {
      console.log(`\n🎉 Found activity across ${repliesFound} icebreaker thread(s)!`);
    }
  } catch (err) {
    console.error("Error reading messages:", err.message);
  }
}

main().catch(console.error);
