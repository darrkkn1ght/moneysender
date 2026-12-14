import fs from "node:fs";

const allMap = new Map();

function add(id, name, username, source) {
  if (!id || typeof id !== "string") return;
  const cleanId = id.trim().toLowerCase();
  if (!/^[0-9a-f]{20}$/.test(cleanId)) return;

  const existing = allMap.get(cleanId);
  if (!existing) {
    allMap.set(cleanId, {
      id: cleanId,
      username: username || null,
      name: name && typeof name === "string" ? name.trim() : null,
      source
    });
  } else {
    if (username && !existing.username) existing.username = username;
    if (name && (!existing.name || existing.name === "Player")) existing.name = name.trim();
  }
}

// 1. mega_contacts_list.json
try {
  const d = JSON.parse(fs.readFileSync("./mega_contacts_list.json", "utf8"));
  for (const item of d) add(item.id, item.name, item.username, "mega_contacts_list");
} catch {}

// 2. all_discovered_players.json
try {
  const d = JSON.parse(fs.readFileSync("./all_discovered_players.json", "utf8"));
  for (const item of d) add(item.id, item.name, item.username, "discovered_players");
} catch {}

// 3. all_contacts_combined.json
try {
  const d = JSON.parse(fs.readFileSync("./all_contacts_combined.json", "utf8"));
  for (const item of d) add(item.id, item.name, item.username, "all_contacts_combined");
} catch {}

// 4. inbox_threads_full.json
try {
  const d = JSON.parse(fs.readFileSync("./inbox_threads_full.json", "utf8"));
  for (const item of d) {
    add(item.with || item.id, item.name, item.username, "inbox_threads");
    if (Array.isArray(item.messages)) {
      for (const m of item.messages) {
        add(m.sender || m.from || m.to, null, null, "inbox_messages");
      }
    }
  }
} catch {}

// 5. recipients_to_message.json
try {
  const d = JSON.parse(fs.readFileSync("./recipients_to_message.json", "utf8"));
  for (const item of d) add(item.id, item.name, item.username, "recipients_to_message");
} catch {}

// 6. current_incoming_messages.json
try {
  const d = JSON.parse(fs.readFileSync("./current_incoming_messages.json", "utf8"));
  for (const item of d) add(item.sender || item.from || item.id, item.name, item.username, "incoming_messages");
} catch {}

// 7. discovery_results.json
try {
  const d = JSON.parse(fs.readFileSync("./discovery_results.json", "utf8"));
  function scan(obj) {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && /^[0-9a-f]{20}$/i.test(v)) {
        add(v, obj.name || null, obj.username || null, "discovery_results");
      } else if (typeof v === "object") {
        scan(v);
      }
    }
  }
  scan(d);
} catch {}

// 8. whot_discovery.json
try {
  const d = JSON.parse(fs.readFileSync("./whot_discovery.json", "utf8"));
  function scanWhot(obj) {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && /^[0-9a-f]{20}$/i.test(v)) {
        add(v, obj.name || null, obj.username || null, "whot_discovery");
      } else if (typeof v === "object") {
        scanWhot(v);
      }
    }
  }
  scanWhot(d);
} catch {}

// 9. club_discovery.json
try {
  const d = JSON.parse(fs.readFileSync("./club_discovery.json", "utf8"));
  function scanClub(obj) {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && /^[0-9a-f]{20}$/i.test(v)) {
        add(v, obj.name || null, obj.username || null, "club_discovery");
      } else if (typeof v === "object") {
        scanClub(v);
      }
    }
  }
  scanClub(d);
} catch {}

console.log(`Current deduplicated unique contacts across all local databases: ${allMap.size}`);
