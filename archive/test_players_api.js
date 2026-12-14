import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

async function test(url) {
  try {
    const res = await fetch(url, { headers });
    console.log(`\nURL: ${url} -> status: ${res.status}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        console.log(`Array length: ${data.length}, Sample:`, data[0]);
      } else {
        console.log(`Keys:`, Object.keys(data));
        for (const k of Object.keys(data)) {
          if (Array.isArray(data[k])) {
            console.log(`  data.${k} length: ${data[k].length}, Sample:`, data[k][0]);
          } else if (typeof data[k] === "object" && data[k] !== null) {
            console.log(`  data.${k} is object with keys:`, Object.keys(data[k]).slice(0, 5));
          } else {
            console.log(`  data.${k}:`, data[k]);
          }
        }
      }
    }
  } catch (e) {
    console.error(`Error for ${url}:`, e.message);
  }
}

async function run() {
  await test("https://lagoslife.app/api/players");
  await test("https://lagoslife.app/api/players?online=1");
  await test("https://lagoslife.app/api/players?active=1");
  await test("https://lagoslife.app/api/homes?map=1");
  await test("https://lagoslife.app/api/world");
}

run();
