import fs from "node:fs";

const files = fs.readdirSync("./chunks");
const patterns = [
  "third letter",
  "fourth letter",
  "fifth letter",
  "last mark",
  "letter is",
  "3 of 5",
  "4 of 5"
];

for (const f of files) {
  if (!f.endsWith(".js")) continue;
  const content = fs.readFileSync(`./chunks/${f}`, "utf8").toLowerCase();
  for (const pat of patterns) {
    let idx = 0;
    while ((idx = content.indexOf(pat, idx)) !== -1) {
      console.log(`Found '${pat}' in ${f} at ${idx}:`);
      console.log(content.slice(Math.max(0, idx - 150), Math.min(content.length, idx + 250)));
      idx += pat.length + 10;
    }
  }
}
