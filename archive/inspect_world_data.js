import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "content-type": "application/json",
  "user-agent": "Mozilla/5.0"
};

async function run() {
  const res = await fetch("https://lagoslife.app/api/world", {
    method: "POST",
    headers,
    body: JSON.stringify({})
  });
  const data = await res.json();
  console.log("Keys in /api/world response:", Object.keys(data));
  console.log("online count:", data.online);
  console.log("players count:", Array.isArray(data.players) ? data.players.length : typeof data.players);
  if (Array.isArray(data.players) && data.players.length > 0) {
    console.log("Sample player:", data.players[0]);
  }
  console.log("guests count:", Array.isArray(data.guests) ? data.guests.length : typeof data.guests);
  if (Array.isArray(data.guests) && data.guests.length > 0) {
    console.log("Sample guest:", data.guests[0]);
  }
  fs.writeFileSync("world_response.json", JSON.stringify(data, null, 2));
  console.log("Saved world_response.json");
}

run();
