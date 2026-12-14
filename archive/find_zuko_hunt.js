import fs from "node:fs";

async function run() {
  console.log("1. Checking lagoslife.app HTML for all current script chunks...");
  const res = await fetch("https://lagoslife.app/", {
    headers: {
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
  });
  const html = await res.text();
  const chunkMatches = [...html.matchAll(/_next\/static\/chunks\/([a-zA-Z0-9_\-\.]+?\.js)/g)].map(m => m[1]);
  const uniqueChunks = [...new Set(chunkMatches)];
  console.log(`Found ${uniqueChunks.length} chunks in HTML.`);

  if (!fs.existsSync("./chunks")) {
    fs.mkdirSync("./chunks");
  }

  for (const chunk of uniqueChunks) {
    const url = `https://lagoslife.app/_next/static/chunks/${chunk}`;
    console.log(`Fetching chunk ${chunk}...`);
    try {
      const cRes = await fetch(url);
      if (cRes.ok) {
        const text = await cRes.text();
        fs.writeFileSync(`./chunks/${chunk}`, text);
        if (text.toLowerCase().includes("horsehair") || text.includes("ZUKO_CLUES") || text.toLowerCase().includes("prize hunt")) {
          console.log(`>>> MATCH FOUND IN CHUNK: ${chunk}!`);
        }
      }
    } catch (e) {
      console.log(`Error fetching ${chunk}:`, e.message);
    }
  }

  // Also scan all chunks in ./chunks/ for horsehair, zuko_clues, trial, oath, riddle
  console.log("Scanning all files in ./chunks for 'Horsehair' or riddles...");
  const files = fs.readdirSync("./chunks");
  for (const f of files) {
    if (!f.endsWith(".js")) continue;
    const txt = fs.readFileSync(`./chunks/${f}`, "utf8");
    if (txt.toLowerCase().includes("horsehair")) {
      console.log(`>>> FOUND 'horsehair' in ${f}!`);
      const idx = txt.toLowerCase().indexOf("horsehair");
      console.log(txt.slice(Math.max(0, idx - 400), Math.min(txt.length, idx + 1200)));
    }
    if (txt.includes("ZUKO_CLUES")) {
      const idx = txt.indexOf("ZUKO_CLUES");
      console.log(`>>> FOUND ZUKO_CLUES in ${f} at ${idx}:`);
      console.log(txt.slice(Math.max(0, idx - 500), Math.min(txt.length, idx + 500)));
    }
  }
}

run().catch(console.error);
