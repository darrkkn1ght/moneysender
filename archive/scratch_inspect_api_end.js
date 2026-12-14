import fs from "node:fs";

const file = "./chunks/2cwgo3zqmuqx-.js";
const content = fs.readFileSync(file, "utf8");
const idx = content.indexOf('e.s(["api",0,{');
const endIdx = content.indexOf("}],", idx);
console.log("End of api module:", content.slice(endIdx, endIdx + 50));

