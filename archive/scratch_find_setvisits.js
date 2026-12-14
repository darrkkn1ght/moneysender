import fs from "node:fs";

for (const f of fs.readdirSync("./chunks")) {
  if (!f.endsWith(".js")) continue;
  const content = fs.readFileSync("./chunks/" + f, "utf8");
  if (content.includes("setVisits")) {
    let pos = 0;
    while ((pos = content.indexOf("setVisits", pos)) !== -1) {
      console.log(`FOUND setVisits in ${f} at ${pos}:`);
      console.log(content.slice(Math.max(0, pos - 150), pos + 250));
      console.log("-------------------");
      pos += 9;
    }
  }
}
