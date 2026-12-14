import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

async function checkUrl(url) {
  try {
    const res = await fetch(url, { headers });
    console.log(`\n=== ${url} (Status: ${res.status}) ===`);
    if (res.ok) {
      const text = await res.text();
      try {
        const json = JSON.parse(text);
        if (Array.isArray(json)) {
          console.log(`Array of length ${json.length}`);
          if (json.length > 0) console.log("First item:", JSON.stringify(json[0]).slice(0, 200));
        } else {
          console.log("Keys:", Object.keys(json));
          for (const k of Object.keys(json)) {
            const val = json[k];
            if (Array.isArray(val)) {
              console.log(`  ${k}: Array of length ${val.length}`, val.length > 0 ? JSON.stringify(val[0]).slice(0, 150) : "");
            } else if (typeof val === "object" && val !== null) {
              console.log(`  ${k}: Object keys ->`, Object.keys(val));
            } else {
              console.log(`  ${k}:`, val);
            }
          }
        }
      } catch {
        console.log("HTML/Text length:", text.length, "Snippet:", text.slice(0, 200));
      }
    }
  } catch (e) {
    console.log(`Error checking ${url}:`, e.message);
  }
}

async function run() {
  await checkUrl("https://lagoslife.app/api/stats");
  await checkUrl("https://lagoslife.app/api/online");
  await checkUrl("https://lagoslife.app/api/active");
  await checkUrl("https://lagoslife.app/api/leaderboard");
  await checkUrl("https://lagoslife.app/api/feed");
  await checkUrl("https://lagoslife.app/api/tweets");
  await checkUrl("https://lagoslife.app/api/players?limit=1000");
  await checkUrl("https://lagoslife.app/api/players?page=1");
  await checkUrl("https://lagoslife.app/api/players?page=2");
  await checkUrl("https://lagoslife.app/api/players?offset=50");
  await checkUrl("https://lagoslife.app/api/players?cursor=50");
}

run();
