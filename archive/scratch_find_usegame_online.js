import fs from "node:fs";

for (const f of fs.readdirSync("./chunks")) {
  if (!f.endsWith(".js")) continue;
  const content = fs.readFileSync("./chunks/" + f, "utf8");
  if (content.includes("useGame") && (content.includes(".online") || content.includes("online:"))) {
    let pos = 0;
    while ((pos = content.indexOf("online", pos)) !== -1) {
      const snippet = content.slice(Math.max(0, pos - 150), pos + 200);
      if (snippet.includes("set") || snippet.includes("api") || snippet.includes("world") || snippet.includes("fetch")) {
        console.log(`FOUND in ${f} at ${pos}:`);
        console.log(snippet);
        console.log("================================");
      }
      pos += 6;
    }
  }
}
