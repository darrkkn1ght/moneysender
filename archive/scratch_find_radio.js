import fs from "node:fs";
import path from "node:path";

const dir = "./chunks";
const files = fs.readdirSync(dir);
const terms = ["boombox", "station", "Station", "Radio", "playlist", "audio", "sound"];

for (const term of terms) {
  let found = 0;
  for (const file of files) {
    try {
      const content = fs.readFileSync(path.join(dir, file), "utf8");
      let idx = content.indexOf(term);
      if (idx !== -1) {
        console.log(`=== Found '${term}' in ${file} ===`);
        console.log(content.slice(Math.max(0, idx - 60), Math.min(content.length, idx + 200)));
        found++;
        if (found >= 2) break;
      }
    } catch {}
  }
}
