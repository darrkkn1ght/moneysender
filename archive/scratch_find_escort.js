import fs from "node:fs";
import path from "node:path";

const dir = "./chunks";
const files = fs.readdirSync(dir);
for (const file of files) {
  try {
    const content = fs.readFileSync(path.join(dir, file), "utf8");
    const idx = content.indexOf("escort");
    if (idx !== -1) {
      console.log(`=== In ${file} at ${idx} ===`);
      console.log(content.slice(Math.max(0, idx - 100), Math.min(content.length, idx + 300)));
    }
  } catch {}
}

