import fs from "node:fs";

const content = fs.readFileSync("./chunks/23im8n50_a0ns.js", "utf8");
let pos = 0;
while ((pos = content.indexOf("bg-leaf", pos)) !== -1) {
  console.log(`Match at ${pos}:`);
  console.log(content.slice(Math.max(0, pos - 150), pos + 250));
  console.log("-------------------");
  pos += 7;
}
