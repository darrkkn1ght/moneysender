import fs from "node:fs";
import path from "node:path";

const dir = "./chunks";
const files = fs.readdirSync(dir);
const terms = ["Convoy & seats", "Start a convoy", "Not on your street", "Follow the leader", "6 free seats"];

for (const term of terms) {
  for (const file of files) {
    try {
      const content = fs.readFileSync(path.join(dir, file), "utf8");
      const idx = content.indexOf(term);
      if (idx !== -1) {
        console.log(`=== Found '${term}' in ${file} at ${idx} ===`);
        console.log(content.slice(Math.max(0, idx - 100), Math.min(content.length, idx + 800)));
        break;
      }
    } catch {}
  }
}

