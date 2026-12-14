import fs from "node:fs";

const files = fs.readdirSync("./chunks");
for (const f of files) {
  if (!f.endsWith(".js")) continue;
  const content = fs.readFileSync("./chunks/" + f, "utf8");
  const idx = content.indexOf("Names");
  if (idx !== -1) {
    console.log(`${f} -> snippet: ${content.slice(Math.max(0, idx - 100), idx + 150)}`);
  }
}
