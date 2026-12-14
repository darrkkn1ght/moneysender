import fs from "node:fs";

const files = fs.readdirSync("./chunks");
const keywords = ["hilton", "transcorp", "sheraton", "continental", "chandelier", "room key", "the rock watches", "aso rock", "built to rule"];

for (const file of files) {
  if (!file.endsWith(".js")) continue;
  const content = fs.readFileSync(`./chunks/${file}`, "utf8").toLowerCase();
  for (const kw of keywords) {
    if (content.includes(kw)) {
      console.log(`Matched '${kw}' in ${file}`);
      const idx = content.indexOf(kw);
      console.log(content.slice(Math.max(0, idx - 100), Math.min(content.length, idx + 200)));
    }
  }
}
