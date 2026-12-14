import fs from "node:fs";

const file = "./chunks/2cwgo3zqmuqx-.js";
const content = fs.readFileSync(file, "utf8");
const idx = content.indexOf("sprayParty");
console.log(content.slice(Math.max(0, idx - 100), Math.min(content.length, idx + 1000)));

