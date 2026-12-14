import fs from "node:fs";

const ACCOUNTS = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const milesCookie = ACCOUNTS.find(a => a.user === "milespete").cookie;

async function check() {
  const res = await fetch("https://lagoslife.app/api/messages?with=670e1102156f48e9bbc3", {
    headers: {
      "cookie": milesCookie,
      "accept": "application/json",
      "user-agent": "Mozilla/5.0"
    }
  });
  console.log("Status:", res.status);
  if (res.ok) {
    const data = await res.json();
    console.log("Messages response:", JSON.stringify(data, null, 2).slice(0, 1000));
  }
}

check().catch(console.error);
