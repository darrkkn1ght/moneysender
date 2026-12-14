import fs from "node:fs";

const file = "./chunks/2cwgo3zqmuqx-.js";
const content = fs.readFileSync(file, "utf8");
const idx = content.indexOf("sprayParty");
console.log("=== API Definition ===");
console.log(content.slice(Math.max(0, idx - 100), Math.min(content.length, idx + 500)));

// Let's also find where sprayParty is called in this file or other files
const allCalls = [];
let callIdx = content.indexOf(".sprayParty(");
while (callIdx !== -1) {
  allCalls.push(callIdx);
  callIdx = content.indexOf(".sprayParty(", callIdx + 1);
}
console.log("Found calls in this file:", allCalls);
for (const ci of allCalls) {
  console.log("=== Call at", ci, "===");
  console.log(content.slice(Math.max(0, ci - 200), Math.min(content.length, ci + 800)));
}

