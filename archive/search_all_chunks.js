import fs from "node:fs";

const files = fs.readdirSync("./chunks");

for (const f of files) {
  const content = fs.readFileSync(`./chunks/${f}`, "utf8");
  const terms = [".world(", "api.world", "/api/world", "api.players", "/api/players", "online"];
  for (const t of terms) {
    let idx = 0;
    while ((idx = content.indexOf(t, idx)) !== -1) {
      const start = Math.max(0, idx - 80);
      const end = Math.min(content.length, idx + t.length + 80);
      console.log(`[${f}] ${t} @ ${idx}: ${content.slice(start, end).replace(/\n/g, " ")}`);
      idx += t.length;
    }
  }
}
