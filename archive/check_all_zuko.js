import fs from "node:fs";

const ACCOUNTS = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));

async function run() {
  for (const acc of ACCOUNTS) {
    try {
      const res = await fetch("https://lagoslife.app/api/zuko", {
        headers: {
          "cookie": acc.cookie,
          "accept": "application/json",
          "user-agent": "Mozilla/5.0"
        }
      });
      if (res.ok) {
        const data = await res.json();
        console.log(`Account ${acc.user}:`);
        console.log(JSON.stringify(data, null, 2));
      } else {
        console.log(`Account ${acc.user} status: ${res.status}`);
      }
    } catch (e) {
      console.log(`Account ${acc.user} error: ${e.message}`);
    }
  }
}

run();
