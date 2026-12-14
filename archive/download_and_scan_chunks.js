import fs from "node:fs";

async function run() {
  const homeHtml = fs.readFileSync("home.html", "utf8");
  const scripts = [...homeHtml.matchAll(/src="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map(m => m[1]);
  console.log(`Found ${scripts.length} chunk scripts.`);

  if (!fs.existsSync("./chunks")) fs.mkdirSync("./chunks");

  for (const s of scripts) {
    const filename = s.split("/").pop();
    const filepath = `./chunks/${filename}`;
    if (!fs.existsSync(filepath)) {
      try {
        const res = await fetch(`https://lagoslife.app${s}`);
        if (res.ok) {
          const content = await res.text();
          fs.writeFileSync(filepath, content);
          console.log(`Saved ${filename} (${content.length} bytes)`);
        }
      } catch (e) {
        console.error(`Failed ${s}:`, e.message);
      }
    }
  }

  console.log("Done downloading chunks. Now scanning for /api/ and player/online endpoints...");
  const files = fs.readdirSync("./chunks");
  for (const f of files) {
    const content = fs.readFileSync(`./chunks/${f}`, "utf8");
    const apiMatches = [...content.matchAll(/\/api\/[a-zA-Z0-9_\-\/?=]+/g)].map(m => m[0]);
    if (apiMatches.length > 0) {
      console.log(`\nIn ${f}:`);
      console.log(Array.from(new Set(apiMatches)).join("\n"));
    }
  }
}

run();
