import fs from "node:fs";

const content = fs.readFileSync("./chunks/1y1-wzb6qrhis.js", "utf8");

// Find places by regex {id:"...", city:"...", name:"...", area:"..."}
const matches = [...content.matchAll(/\{id:"([a-zA-Z0-9_]+)",city:"(lagos|abuja|ph)",name:"([^"]+)",area:"([^"]+)",emoji:"([^"]+)",blurb:"([^"]+)"/g)];
console.log(`Found ${matches.length} locations:`);

const byCity = { lagos: [], abuja: [], ph: [] };
for (const m of matches) {
  byCity[m[2]].push({
    id: m[1],
    name: m[3],
    area: m[4],
    emoji: m[5],
    blurb: m[6]
  });
}

fs.writeFileSync("./all_game_locations.json", JSON.stringify(byCity, null, 2));
console.log(`Lagos: ${byCity.lagos.length}, Abuja: ${byCity.abuja.length}, PH: ${byCity.ph.length}`);
