import fs from "node:fs";

const content = fs.readFileSync("./chunks/23im8n50_a0ns.js", "utf8");
console.log(content.slice(28500, 30500));
