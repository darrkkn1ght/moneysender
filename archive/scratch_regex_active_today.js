import fs from "node:fs";

for (const f of fs.readdirSync("./chunks")) {
  if (!f.endsWith(".js")) continue;
  const content = fs.readFileSync("./chunks/" + f, "utf8");
  const regex = /active\s+today/i;
  const match = regex.exec(content);
  if (match) {
    console.log(`FOUND "active today" in ${f} at index ${match.index}:`);
    console.log(content.slice(Math.max(0, match.index - 200), match.index + 300));
  }
}
