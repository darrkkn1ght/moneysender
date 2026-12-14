import fs from "node:fs";

const file = "./chunks/01l-el39c5ayi.js";
const content = fs.readFileSync(file, "utf8");
const regex = /convoy/gi;
let match;
while ((match = regex.exec(content)) !== null) {
  console.log(`Match at ${match.index}:`);
  console.log(content.slice(Math.max(0, match.index - 50), Math.min(content.length, match.index + 200)));
}

