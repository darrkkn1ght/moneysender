import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

async function check() {
  const headers = {
    cookie: miles.cookie,
    accept: "application/json",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
  };

  const res = await fetch(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`, { headers });
  const data = await res.json();
  const msgs = data.messages || [];
  console.log(`Total messages in room: ${msgs.length}`);

  const userMap = new Map();
  for (const m of msgs) {
    if (m.from && m.from !== miles.uid) {
      userMap.set(m.from, {
        id: m.from,
        username: m.username || "",
        lastText: m.text || "",
        lastAt: m.at || m.time || 0
      });
    }
  }

  console.log(`Unique other players in room chat: ${userMap.size}`);
  const list = [...userMap.values()];
  for (const u of list) {
    console.log(`- @${u.username} (${u.id}): "${u.lastText}" (at: ${new Date(u.lastAt).toLocaleString()})`);
  }

  // Also check home guests list
  const homeRes = await fetch(`https://lagoslife.app/api/homes/${miles.uid}`, { headers });
  const homeData = await homeRes.json();
  console.log("\nHome guests array:", homeData.guests);
}

check().catch(console.error);
