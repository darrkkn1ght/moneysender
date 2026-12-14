import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

async function testPrefixExpansion() {
  const existing = new Set(JSON.parse(fs.readFileSync("./mega_contacts_list.json", "utf8")).map(p => p.id.toLowerCase()));
  console.log(`Current existing master database: ${existing.size} players`);

  const testPrefixes = ["ma", "me", "mi", "mo", "mu", "da", "de", "di", "do", "du", "ch", "sh", "th", "bl", "st"];
  let newFound = 0;

  for (const q of testPrefixes) {
    try {
      const res = await fetch(`https://lagoslife.app/api/players?q=${q}`, { headers });
      if (res.ok) {
        const data = await res.json();
        const players = data.players || [];
        let freshForPrefix = 0;
        for (const p of players) {
          if (p.id && !existing.has(p.id.toLowerCase())) {
            existing.add(p.id.toLowerCase());
            newFound++;
            freshForPrefix++;
          }
        }
        console.log(`q="${q}": returned ${players.length} players (${freshForPrefix} brand new!)`);
      }
    } catch (e) {
      console.log(`q="${q}": error ${e.message}`);
    }
  }

  console.log(`\n🎯 In just 15 two-letter prefixes, found ${newFound} brand new players!`);
}

testPrefixExpansion();
