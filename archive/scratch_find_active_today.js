import fs from "node:fs";

for (const f of fs.readdirSync("./chunks")) {
  if (!f.endsWith(".js")) continue;
  const content = fs.readFileSync("./chunks/" + f, "utf8");
  if (content.includes("active today") || content.includes("active") || content.includes("bg-leaf")) {
    let pos = 0;
    while ((pos = content.indexOf("active", pos)) !== -1) {
      const snippet = content.slice(Math.max(0, pos - 100), pos + 150);
      if (snippet.includes("today") || snippet.includes("leaf") || snippet.includes("rounded-full")) {
        console.log(`Match in ${f} at ${pos}:`);
        console.log(snippet);
        console.log("-------------------");
      }
      pos += 6;
    }
  }
}
