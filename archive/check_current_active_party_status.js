import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];
const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));

async function check() {
  const headers = {
    cookie: miles.cookie,
    accept: "application/json",
    "user-agent": "Mozilla/5.0"
  };

  const res = await fetch(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`, { headers });
  const data = await res.json();
  const msgs = data.messages || [];

  console.log(`=== Total Messages in Party Room: ${msgs.length} ===\n`);

  const activeNow = new Map();
  for (const m of msgs) {
    if (m.from && !fleetUids.has(m.from)) {
      activeNow.set(m.from, {
        id: m.from,
        username: m.username || "",
        lastMsg: m.text,
        at: m.at,
        timeStr: new Date(m.at).toLocaleTimeString()
      });
    }
  }

  console.log(`=== Players with recent messages in room: ${activeNow.size} ===`);
  const sorted = [...activeNow.values()].sort((a, b) => b.at - a.at);
  for (const u of sorted) {
    console.log(`- @${u.username} (${u.id}) [${u.timeStr}]: "${u.lastMsg}"`);
  }

  // Also check home occupants
  try {
    const homeRes = await fetch(`https://lagoslife.app/api/homes/${miles.uid}`, { headers });
    const homeData = await homeRes.json();
    console.log("\nHome Occupants array:", homeData.guests);
  } catch (e) {}
}

check();
