import fs from "node:fs";
import crypto from "node:crypto";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");
const blaq = accounts.find(a => a.user === "blaqsebastian" || a.id === "acc_2");

async function check() {
  const headers = {
    cookie: miles.cookie,
    accept: "application/json",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
  };

  console.log("=== 1. Testing PIN 4343 on Miles Pete ===");
  try {
    const res = await fetch("https://lagoslife.app/api/send", {
      method: "POST",
      headers: {
        ...headers,
        "content-type": "application/json",
        "idempotency-key": crypto.randomUUID()
      },
      body: JSON.stringify({
        to: blaq.uid,
        amount: 1000,
        pin: "4343"
      })
    });
    const data = await res.json().catch(() => ({}));
    console.log("PIN Send Result:", res.status, data);
  } catch (e) {
    console.error("PIN test error:", e);
  }

  console.log("\n=== 2. Checking for Invites in Inbox ===");
  try {
    const res = await fetch("https://lagoslife.app/api/messages", { headers });
    const data = await res.json();
    const threads = data.threads || [];
    const recentInvites = [];
    for (const t of threads) {
      if (t.lastMessage && (t.lastMessage.includes("invite") || t.lastMessage.includes("🏠") || t.lastMessage.includes("door"))) {
        recentInvites.push({
          username: t.username,
          name: t.name,
          lastMessage: t.lastMessage,
          at: new Date(t.updatedAt || t.at).toLocaleTimeString()
        });
      }
    }
    console.log("Threads with invite phrases:", recentInvites.slice(0, 10));

    // Also show top 5 most recent threads regardless of phrase
    console.log("\nTop 5 Most Recent Threads in Inbox:");
    for (const t of threads.slice(0, 5)) {
      console.log(`- @${t.username} (${t.name}): "${t.lastMessage}" (${new Date(t.updatedAt || t.at).toLocaleTimeString()})`);
    }
  } catch (e) {
    console.error("Inbox check error:", e);
  }

  console.log("\n=== 3. Checking Door Knocks ===");
  try {
    const res = await fetch(`https://lagoslife.app/api/homes/${miles.uid}/knock`, { headers });
    const data = await res.json();
    console.log("Knock status:", data);
  } catch (e) {
    console.error("Knock check error:", e);
  }

  console.log("\n=== 4. Checking Room Chat for new attendees ===");
  try {
    const res = await fetch(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`, { headers });
    const data = await res.json();
    const msgs = data.messages || [];
    console.log(`Total messages in party room: ${msgs.length}`);
    const last10 = msgs.slice(-10);
    for (const m of last10) {
      console.log(`- @${m.username || m.from}: "${m.text}" (${new Date(m.at).toLocaleTimeString()})`);
    }
  } catch (e) {
    console.error("Room check error:", e);
  }
}

check();
