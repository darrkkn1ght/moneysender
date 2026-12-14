import fs from "node:fs";

const file = "./chunks/08e2mb9i-svq1.js";
const content = fs.readFileSync(file, "utf8");
const idx = content.indexOf("436776");
console.log(content.slice(idx - 1500, idx + 100));

