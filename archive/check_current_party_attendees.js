import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

async function check() {
  const headers = {
    cookie: miles.cookie,
    accept: "application/json",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
  };

  console.log("=== 1. Checking /api/room ===");
  try {
    const res = await fetch(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`, { headers });
    const data = await res.json();
    console.log("Room response keys:", Object.keys(data));
    if (data.messages) {
      console.log(`Total messages in room: ${data.messages.length}`);
      const recent = data.messages.slice(-15);
      console.log("Recent messages:", JSON.stringify(recent, null, 2));
    }
    if (data.guests || data.users || data.occupants || data.members) {
      console.log("Direct guests in room payload:", data.guests || data.users || data.occupants || data.members);
    }
  } catch (e) {
    console.error("Room error:", e);
  }

  console.log("\n=== 2. Checking /api/homes/bc745837935d45efbf47 ===");
  try {
    const res = await fetch(`https://lagoslife.app/api/homes/${miles.uid}`, { headers });
    const data = await res.json();
    console.log("Home data:", JSON.stringify(data, null, 2));
  } catch (e) {
    console.error("Home error:", e);
  }

  console.log("\n=== 3. Checking /api/homes/bc745837935d45efbf47/knock ===");
  try {
    const res = await fetch(`https://lagoslife.app/api/homes/${miles.uid}/knock`, { headers });
    const data = await res.json();
    console.log("Knock data:", JSON.stringify(data, null, 2));
  } catch (e) {
    console.error("Knock error:", e);
  }
}

check();
