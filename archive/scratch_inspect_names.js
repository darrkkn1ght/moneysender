import fs from "node:fs";

const content = fs.readFileSync("./chunks/23im8n50_a0ns.js", "utf8");
const idx = content.indexOf("useMapNames");
console.log(content.slice(Math.max(0, idx - 400), idx + 800));
