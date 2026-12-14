import fs from "node:fs";

const file = "./chunks/2cwgo3zqmuqx-.js";
const content = fs.readFileSync(file, "utf8");
// Let's find exported component names: e.s([ ... ])
const regex = /e\.s\(\[([^\]]+)\]/g;
let m;
while ((m = regex.exec(content)) !== null) {
  console.log(m[0].slice(0, 100));
}

