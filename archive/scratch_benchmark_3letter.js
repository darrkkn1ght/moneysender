import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

const existing = new Set(JSON.parse(fs.readFileSync("./mega_contacts_list.json", "utf8")).map(p => p.id.toLowerCase()));
console.log(`Starting with ${existing.size} existing unique players.`);

const roots = [
  "ade", "olu", "chi", "ibe", "dan", "bar", "ayo", "tai", "keh", "tem", "fol", "toy", "eni", "ope",
  "fun", "bol", "seg", "kay", "kun", "tob", "fay", "rot", "bis", "buk", "ron", "dam", "lan", "abd",
  "ahm", "moh", "zar", "har", "ibr", "fat", "ais", "had", "ram", "asi", "naf", "haw", "ruk", "sum",
  "bil", "san", "gar", "she", "mam", "kud", "mut", "ras", "sul", "hab", "mur", "mus", "kam", "taf",
  "kin", "que", "big", "bad", "god", "sta", "mon", "cas", "war", "pro", "bos", "fly", "sky", "ice"
];

let newFound = 0;

async function run() {
  for (const q of roots) {
    try {
      const res = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`, { headers });
      if (res.ok) {
        const data = await res.json();
        const players = data.players || [];
        for (const p of players) {
          if (p.id && !existing.has(p.id.toLowerCase())) {
            existing.add(p.id.toLowerCase());
            newFound++;
          }
        }
      }
      await new Promise(r => setTimeout(r, 60));
    } catch (e) {}
  }

  console.log(`✅ Finished 70 roots: Found ${newFound} BRAND NEW players not previously in our database!`);
}

run();
