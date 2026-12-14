import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

async function testUrl(url) {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
    console.log(`${url} -> status ${res.status}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        console.log(`  Array length: ${data.length}`);
      } else {
        console.log(`  Keys:`, Object.keys(data));
        for (const k of Object.keys(data)) {
          if (Array.isArray(data[k])) {
            console.log(`    ${k} count: ${data[k].length}`);
            const onlineCount = data[k].filter(x => x && (x.online || x.atHome)).length;
            if (onlineCount > 0) {
              console.log(`    ${k} online/atHome count: ${onlineCount}`);
            }
          }
        }
      }
    }
  } catch (e) {
    console.log(`${url} -> error: ${e.message}`);
  }
}

async function run() {
  await testUrl("https://lagoslife.app/api/homes");
  await testUrl("https://lagoslife.app/api/homes?map=1");
  await testUrl("https://lagoslife.app/api/homes?city=abuja");
  await testUrl("https://lagoslife.app/api/homes?city=ph");
  await testUrl("https://lagoslife.app/api/homes?all=1");
  await testUrl("https://lagoslife.app/api/homes?limit=1000");
  await testUrl("https://lagoslife.app/api/gov?full=1");
  await testUrl("https://lagoslife.app/api/shop");
  await testUrl("https://lagoslife.app/api/company");
  await testUrl("https://lagoslife.app/api/jobs");
  await testUrl("https://lagoslife.app/api/messages");
}

run();
