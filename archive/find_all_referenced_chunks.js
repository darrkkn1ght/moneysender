import fs from "node:fs";

// Scan turbopack chunks or chunk manifest
async function scanAllChunks() {
  const html = await (await fetch("https://lagoslife.app/")).text();
  const manifestMatches = [...html.matchAll(/"static\/chunks\/([a-zA-Z0-9_\-\.]+?\.js)"/g)].map(m => m[1]);
  console.log("Manifest chunks found:", manifestMatches.length);

  // Also check turbopack files
  const turbopackFiles = fs.readdirSync("./chunks");
  const allKnown = new Set(turbopackFiles);

  for (const f of turbopackFiles) {
    if (!f.endsWith(".js")) continue;
    const txt = fs.readFileSync(`./chunks/${f}`, "utf8");
    // Find all chunk names referenced in txt
    const matches = [...txt.matchAll(/([a-zA-Z0-9_\-]{8,25}\.js)/g)].map(m => m[1]);
    for (const m of matches) {
      if (!allKnown.has(m) && !m.includes("turnstile") && !m.includes("polyfill")) {
        allKnown.add(m);
        // Try download
        try {
          const res = await fetch(`https://lagoslife.app/_next/static/chunks/${m}`);
          if (res.ok) {
            const body = await res.text();
            fs.writeFileSync(`./chunks/${m}`, body);
            console.log(`Downloaded extra chunk: ${m} (${body.length} bytes)`);
            if (body.toLowerCase().includes("horsehair") || body.toLowerCase().includes("letter 1") || body.includes("ZUKO")) {
              console.log(`>>> FOUND KEYWORD IN EXTRA CHUNK: ${m}!`);
            }
          }
        } catch {}
      }
    }
  }
}

scanAllChunks().catch(console.error);
