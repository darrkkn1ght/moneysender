import fs from "node:fs";

const content = fs.readFileSync("./chunks/0-65o91keb5h5.js", "utf8");
for (const term of ["guests", "roam", "players", "online", "active today", "govRun", "slogan", "governor"]) {
  let count = 0;
  let pos = 0;
  while ((pos = content.indexOf(term, pos)) !== -1) {
    count++;
    if (count <= 2) {
      console.log(`[${term}] at ${pos}: ${content.slice(Math.max(0, pos - 60), pos + 100)}`);
    }
    pos += term.length;
  }
  console.log(`Term "${term}": ${count} occurrences`);
}
