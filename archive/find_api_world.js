import fs from "node:fs";

const files = fs.readdirSync("./chunks");

for (const f of files) {
  const content = fs.readFileSync(`./chunks/${f}`, "utf8");
  let idx = 0;
  while ((idx = content.indexOf("api.world", idx)) !== -1) {
    console.log(`[${f}] api.world at ${idx}:`);
    console.log(content.slice(Math.max(0, idx - 100), Math.min(content.length, idx + 200)));
    idx += 9;
  }
}
