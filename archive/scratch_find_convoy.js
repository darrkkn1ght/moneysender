import fs from "node:fs";
import path from "node:path";

const dir = "./chunks";
const files = fs.readdirSync(dir);
const terms = ["convoy", "squad", "/api/squad", "/api/convoy"];

for (const term of terms) {
  let count = 0;
  for (const file of files) {
    try {
      const content = fs.readFileSync(path.join(dir, file), "utf8");
      let idx = content.indexOf(term);
      while (idx !== -1 && count < 5) {
        console.log(`=== Found '${term}' in ${file} at ${idx} ===`);
        console.log(content.slice(Math.max(0, idx - 80), Math.min(content.length, idx + 180)));
        count++;
        idx = content.indexOf(term, idx + term.length + 50);
      }
    } catch {}
  }
}

