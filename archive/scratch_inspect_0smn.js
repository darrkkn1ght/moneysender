import fs from "node:fs";

const content = fs.readFileSync("./chunks/0smn-qem3soic.js", "utf8");
const idx = content.indexOf("useMapNames");
console.log(content.slice(Math.max(0, idx - 1500), idx + 500));
