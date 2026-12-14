import fs from "node:fs";

for (const f of ["23im8n50_a0ns.js", "3b9i0o-yt98wd.js"]) {
  if (!fs.existsSync("./chunks/" + f)) continue;
  const content = fs.readFileSync("./chunks/" + f, "utf8");
  const idx = content.indexOf("e.online");
  if (idx !== -1) {
    console.log(`FOUND in ${f}:`);
    console.log(content.slice(Math.max(0, idx - 500), idx + 1000));
  }
}
