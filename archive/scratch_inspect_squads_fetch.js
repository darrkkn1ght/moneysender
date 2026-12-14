import fs from "node:fs";

const file = "./chunks/08e2mb9i-svq1.js";
const content = fs.readFileSync(file, "utf8");
const idx = content.indexOf('squadsApi",0,{');
console.log(content.slice(idx - 600, idx));

