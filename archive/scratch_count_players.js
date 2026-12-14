import fs from "node:fs";

function countFile(name) {
  if (!fs.existsSync(name)) return "Not found";
  try {
    if (name.endsWith(".json")) {
      const data = JSON.parse(fs.readFileSync(name, "utf8"));
      return Array.isArray(data) ? data.length : Object.keys(data).length;
    } else {
      const lines = fs.readFileSync(name, "utf8").trim().split("\n").filter(Boolean);
      return lines.length;
    }
  } catch (e) {
    return `Error: ${e.message}`;
  }
}

console.log("=== PLAYER DATABASE COUNTS ===");
console.log("mega_contacts_list.json:  ", countFile("./mega_contacts_list.json"));
console.log("all_player_ids.txt:        ", countFile("./all_player_ids.txt"));
console.log("active_online_players.json:", countFile("./active_online_players.json"));
console.log("all_discovered_players.json:", countFile("./all_discovered_players.json"));
console.log("all_player_ids.json:       ", countFile("./all_player_ids.json"));
console.log("all_contacts_combined.json:", countFile("./all_contacts_combined.json"));

// Check unique IDs across all files combined
const masterSet = new Set();
for (const f of ["./mega_contacts_list.json", "./all_discovered_players.json", "./all_contacts_combined.json", "./active_online_players.json"]) {
  if (fs.existsSync(f)) {
    try {
      const arr = JSON.parse(fs.readFileSync(f, "utf8"));
      for (const item of arr) {
        const id = item.id || item.with;
        if (id && typeof id === "string" && /^[0-9a-f]{20}$/i.test(id.trim())) {
          masterSet.add(id.trim().toLowerCase());
        }
      }
    } catch {}
  }
}
if (fs.existsSync("./all_player_ids.txt")) {
  const lines = fs.readFileSync("./all_player_ids.txt", "utf8").split("\n");
  for (const l of lines) {
    const id = l.trim().toLowerCase();
    if (/^[0-9a-f]{20}$/.test(id)) masterSet.add(id);
  }
}
console.log("\nTOTAL DE-DUPLICATED UNIQUE PLAYER IDs:", masterSet.size);
