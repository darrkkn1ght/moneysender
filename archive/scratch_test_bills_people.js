import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

async function testBillsPeople() {
  const res = await fetch("https://lagoslife.app/api/bills?people=1&q=ade", { headers });
  console.log("Status:", res.status);
  const data = await res.json().catch(() => ({}));
  console.log("Bills people data keys:", Object.keys(data));
  if (data.people) console.log("People count:", data.people.length, "Sample:", data.people[0]);
}

testBillsPeople();
