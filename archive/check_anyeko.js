import fs from "node:fs";

const ACCOUNTS = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const milesCookie = ACCOUNTS.find(a => a.user === "milespete").cookie;

async function check() {
  const res = await fetch("https://lagoslife.app/api/players?q=anyeko", {
    headers: { "cookie": milesCookie, "accept": "application/json", "user-agent": "Mozilla/5.0" }
  });
  console.log("Search 'anyeko':", await res.json());

  const res2 = await fetch("https://lagoslife.app/api/players?q=danyeko", {
    headers: { "cookie": milesCookie, "accept": "application/json", "user-agent": "Mozilla/5.0" }
  });
  console.log("Search 'danyeko':", await res2.json());
}

check();
