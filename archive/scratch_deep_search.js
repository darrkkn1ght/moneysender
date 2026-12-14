import fs from "node:fs";
import path from "node:path";

function searchDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const ent of entries) {
    if (ent.name === ".git" || ent.name === "node_modules") continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      searchDir(full);
    } else {
      try {
        const str = fs.readFileSync(full, "utf8");
        if (str.includes("active today") || str.includes("text-leaf-deep")) {
          console.log(`Found in: ${full}`);
          let pos = 0;
          while ((pos = str.indexOf("text-leaf-deep", pos)) !== -1) {
            console.log(`  Snippet around text-leaf-deep (${pos}):`);
            console.log(str.slice(Math.max(0, pos - 150), pos + 200));
            pos += 14;
          }
          let pos2 = 0;
          while ((pos2 = str.indexOf("active today", pos2)) !== -1) {
            console.log(`  Snippet around active today (${pos2}):`);
            console.log(str.slice(Math.max(0, pos2 - 150), pos2 + 200));
            pos2 += 12;
          }
        }
      } catch {}
    }
  }
}

searchDir(".");
