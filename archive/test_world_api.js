import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "content-type": "application/json",
  "user-agent": "Mozilla/5.0"
};

async function testWorld(body) {
  try {
    const res = await fetch("https://lagoslife.app/api/world", {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });
    console.log(`POST /api/world with ${JSON.stringify(body)} -> Status: ${res.status}`);
    const text = await res.text();
    console.log(`Response:`, text.slice(0, 500));
  } catch (e) {
    console.error("Error:", e.message);
  }
}

async function run() {
  await testWorld({});
  await testWorld({ location: "bananaIsland" });
  await testWorld({ location: "club" });
  await testWorld({ location: "island" });
}

run();
