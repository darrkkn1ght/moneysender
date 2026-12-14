import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const cookie = accounts[0].cookie;

async function run() {
  const res = await fetch("https://lagoslife.app/", {
    headers: {
      cookie,
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
  });
  console.log("Status:", res.status);
  const html = await res.text();
  console.log("HTML length:", html.length);
  
  // Look for any mentions of 16000, 16,000, "online", etc.
  const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map(m => m[1]);
  console.log("Scripts found:", scripts);

  // Look for build manifest
  const manifestMatch = html.match(/src="(\/_next\/static\/[^\/]+\/_buildManifest\.js)"/);
  console.log("Build manifest match:", manifestMatch ? manifestMatch[1] : null);

  // Check if there is next data or inline JSON
  const nextData = html.match(/<script id="__NEXT_DATA__" type="application\/json">([^<]+)<\/script>/);
  if (nextData) {
    console.log("NEXT_DATA found, length:", nextData[1].length);
    fs.writeFileSync("next_data.json", nextData[1]);
  }
}

run();
