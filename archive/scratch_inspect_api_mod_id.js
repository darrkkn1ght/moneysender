import fs from "node:fs";

const file = "./chunks/2cwgo3zqmuqx-.js";
const content = fs.readFileSync(file, "utf8");
const idx = content.indexOf('e.s(["api",0,{');
console.log(content.slice(idx + 500, idx + 1600));

