import fs from "node:fs";

const content = fs.readFileSync("./chunks/1kuchfzw5ayqj.js", "utf8");

const terms = ["/api/players", "/api/world", "/api/social", "/api/party", "online"];

for (const term of terms) {
  console.log(`\n================= SEARCH: ${term} =================`);
  let idx = 0;
  let count = 0;
  while ((idx = content.indexOf(term, idx)) !== -1 && count < 10) {
    const start = Math.max(0, idx - 100);
    const end = Math.min(content.length, idx + term.length + 100);
    console.log(`[${idx}]: ...${content.slice(start, end).replace(/\n/g, " ")}...`);
    idx += term.length;
    count++;
  }
}
