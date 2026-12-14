import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

async function testQ(q) {
  const res = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`, { headers });
  const data = await res.json().catch(() => ({}));
  console.log(`q="${q}": status ${res.status}, players count: ${data.players?.length || 0}`);
}

async function run() {
  await testQ("a");
  await testQ("ad");
  await testQ("ade");
  await testQ("olu");
  await testQ("chi");
  await testQ("dan");
  await testQ("king");
}

run();
