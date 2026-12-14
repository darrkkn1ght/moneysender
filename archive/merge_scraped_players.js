import fs from "node:fs";
import path from "node:path";

function loadJson(file, fallback = []) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function runMerge() {
  const possibleFiles = [
    "./scraped_online_players.json",
    "./scraped_all_players.json",
    path.join(process.env.USERPROFILE || "", "Downloads", "scraped_online_players.json"),
    path.join(process.env.USERPROFILE || "", "Downloads", "scraped_all_players.json")
  ];

  let foundNew = 0;
  const masterMap = new Map();
  const onlineMap = new Map();

  // Load existing mega list
  const existingMega = loadJson("./mega_contacts_list.json", []);
  for (const item of existingMega) {
    if (item.id) masterMap.set(item.id.toLowerCase(), item);
  }

  // Load existing active online list
  const existingOnline = loadJson("./active_online_players.json", []);
  for (const item of existingOnline) {
    if (item.id) onlineMap.set(item.id.toLowerCase(), item);
  }

  console.log(`Starting master count: ${masterMap.size} | Existing online count: ${onlineMap.size}`);

  // Ingest any scraped files
  for (const fp of possibleFiles) {
    if (fs.existsSync(fp)) {
      console.log(`Found scraped file: ${fp}`);
      const data = loadJson(fp, []);
      for (const p of data) {
        if (!p.id) continue;
        const id = p.id.toLowerCase();
        if (!masterMap.has(id)) {
          masterMap.set(id, p);
          foundNew++;
        } else {
          const ex = masterMap.get(id);
          if (p.username && !ex.username) ex.username = p.username;
          if (p.name && (!ex.name || ex.name === "Player")) ex.name = p.name;
          if (p.online) ex.online = true;
        }

        if (p.online || p.atHome) {
          onlineMap.set(id, masterMap.get(id) || p);
        }
      }
    }
  }

  // Save back
  const fullList = Array.from(masterMap.values());
  const onlineList = Array.from(onlineMap.values());

  fs.writeFileSync("./mega_contacts_list.json", JSON.stringify(fullList, null, 2));
  fs.writeFileSync("./active_online_players.json", JSON.stringify(onlineList, null, 2));
  fs.writeFileSync("./all_player_ids.txt", fullList.map(p => p.id).join("\n") + "\n");
  fs.writeFileSync("./online_player_ids.txt", onlineList.map(p => p.id).join("\n") + "\n");

  console.log(`\n🎉 Merge Complete!`);
  console.log(`Master Database: ${fullList.length} total players (+${foundNew} new)`);
  console.log(`Active Online Players: ${onlineList.length} currently online`);
}

runMerge();
