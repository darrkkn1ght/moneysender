import fs from "node:fs";

const content = fs.readFileSync("./chunks/3j_t1jxacd1kl.js", "utf8");
console.log(content.slice(88500, 89500));
