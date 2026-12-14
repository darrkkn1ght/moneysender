import fs from "node:fs";
import path from "node:path";

const dir = "./chunks";
const files = fs.readdirSync(dir);
for (const file of files) {
  try {
    const content = fs.readFileSync(path.join(dir, file), "utf8");
    const regex = /convoy/gi;
    let match;
    while ((match = regex.exec(content)) !== null) {
      console.log(`=== Match in ${file} at index ${match.index} ===`);
      console.log(content.slice(Math.max(0, match.index - 100), Math.min(content.length, match.index + 200)));
    }
  } catch {}
}

