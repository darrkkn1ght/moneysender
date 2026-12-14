import fs from "node:fs";

const file = "./chunks/01l-el39c5ayi.js";
const content = fs.readFileSync(file, "utf8");
const idx = content.indexOf("free seats");
console.log(content.slice(Math.max(0, idx - 800), Math.min(content.length, idx + 1500)));

