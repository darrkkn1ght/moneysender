import fs from "node:fs";

for (const f of fs.readdirSync("./chunks")) {
  if (!f.endsWith(".js")) continue;
  const content = fs.readFileSync("./chunks/" + f, "utf8");
  if (content.includes('"useMapNames"') || content.includes("'useMapNames'")) {
    console.log(`Found useMapNames in ${f}`);
    const idx = content.indexOf("useMapNames");
    console.log(content.slice(Math.max(0, idx - 100), idx + 300));
  }
}
