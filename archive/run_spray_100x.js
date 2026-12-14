import fs from "node:fs";
import path from "node:path";

const COOKIE = "ll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=f0b468937237959284c8255de11e7e3c6137a26fd0f8859c796602bb7aeb5e43; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IkNTOFk0UWxmTWw4TTlJV1AiLCJlIjoxNzkzOTQyMTI0NTQ5fQ.H4ReN-7Z5oTJujxkUvyA-QR0tmiSbIRoyHLZZln7PDQ";
const PIN = "499703";

// 1. Check chunks for sprayParty calls and stack options
const files = fs.readdirSync("./chunks").filter(f => f.endsWith(".js"));
for (const f of files) {
  const c = fs.readFileSync(path.join("./chunks", f), "utf8");
  let idx = c.indexOf("sprayParty(");
  while (idx !== -1) {
    console.log(`[Chunk ${f} @ ${idx}]:`, c.slice(Math.max(0, idx - 250), Math.min(c.length, idx + 350)));
    idx = c.indexOf("sprayParty(", idx + 1);
  }
}

// 2. Check /api/save and /api/parties for @milespete's current party/host
const headers = {
  "Content-Type": "application/json",
  "Cookie": COOKIE,
  "Origin": "https://lagoslife.app",
  "Referer": "https://lagoslife.app/",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
};

async function main() {
  const saveRes = await fetch("https://lagoslife.app/api/save", { headers });
  const save = await saveRes.json();
  const g = save.game || {};
  console.log("Player money:", g.money, "location:", g.location, "visiting:", g.visiting, "party:", g.party);

  const partiesRes = await fetch("https://lagoslife.app/api/parties?full=1", { headers });
  const parties = await partiesRes.json().catch(() => ({}));
  console.log("Active parties:", JSON.stringify(parties, null, 2).slice(0, 1500));
}

main().catch(console.error);

