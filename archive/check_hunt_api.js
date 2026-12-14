import fs from "node:fs";

const ACCOUNTS = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const cookie = ACCOUNTS[0].cookie; // milespete

async function check() {
  console.log("Checking save data for zuko / hunt...");
  try {
    const res = await fetch("https://lagoslife.app/api/save", {
      headers: {
        "cookie": cookie,
        "accept": "application/json",
        "user-agent": "Mozilla/5.0"
      }
    });
    if (res.ok) {
      const data = await res.json();
      // Search data for 'zuko' or 'hunt' or 'letter'
      const str = JSON.stringify(data);
      console.log("Save data contains 'zuko'?", str.toLowerCase().includes("zuko"));
      console.log("Save data contains 'hunt'?", str.toLowerCase().includes("hunt"));
      console.log("Save data contains 'horsehair'?", str.toLowerCase().includes("horsehair"));
      
      // Print anything related to zuko in game object
      if (data.game?.zuko) console.log("game.zuko:", JSON.stringify(data.game.zuko, null, 2));
      if (data.snap?.zuko) console.log("snap.zuko:", JSON.stringify(data.snap.zuko, null, 2));
      if (data.game?.hunt) console.log("game.hunt:", JSON.stringify(data.game.hunt, null, 2));
    }
  } catch (e) {
    console.error("Save error:", e.message);
  }

  // Check possible api routes
  const endpoints = [
    "/api/zuko",
    "/api/zuko/hunt",
    "/api/zuko/album",
    "/api/zuko/clues",
    "/api/hunt",
    "/api/letters",
    "/api/events",
    "/api/prize-hunt"
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetch(`https://lagoslife.app${ep}`, {
        headers: { "cookie": cookie, "accept": "application/json", "user-agent": "Mozilla/5.0" }
      });
      console.log(`Endpoint ${ep} status: ${res.status}`);
      if (res.ok) {
        const json = await res.json().catch(() => null);
        console.log(`Endpoint ${ep} response:`, JSON.stringify(json)?.slice(0, 300));
      }
    } catch (e) {
      console.log(`Endpoint ${ep} error:`, e.message);
    }
  }
}

check();
