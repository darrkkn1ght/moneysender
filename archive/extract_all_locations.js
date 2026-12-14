import fs from "node:fs";

const files = fs.readdirSync("./chunks");
const allLocs = [];

for (const f of files) {
  if (!f.endsWith(".js")) continue;
  const content = fs.readFileSync(`./chunks/${f}`, "utf8");
  const matches = [...content.matchAll(/\{id:"([a-zA-Z0-9_]+)",(?:city:"(lagos|abuja|ph)",)?name:"([^"]+)",area:"([^"]+)",emoji:"([^"]+)",blurb:"([^"]+)"/g)];
  for (const m of matches) {
    allLocs.push({
      id: m[1],
      city: m[2] || "lagos",
      name: m[3],
      area: m[4],
      emoji: m[5],
      blurb: m[6]
    });
  }
}

// Deduplicate
const unique = [];
const seen = new Set();
for (const loc of allLocs) {
  if (!seen.has(loc.name)) {
    seen.add(loc.name);
    unique.push(loc);
  }
}

console.log("Total unique locations found:", unique.length);
fs.writeFileSync("./all_extracted_locations.json", JSON.stringify(unique, null, 2));
