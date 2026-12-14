import fs from "node:fs";

const file = "./chunks/08e2mb9i-svq1.js";
const content = fs.readFileSync(file, "utf8");
const idx = content.indexOf("squadsApi");
console.log(content.slice(Math.max(0, idx - 50), Math.min(content.length, idx + 800)));

