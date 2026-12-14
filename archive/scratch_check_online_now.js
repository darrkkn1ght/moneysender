import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

async function test() {
  console.log("Fetching /api/homes?map=1 ...");
  const res1 = await fetch("https://lagoslife.app/api/homes?map=1", { headers });
  if (res1.ok) {
    const data1 = await res1.json();
    console.log("data1 keys:", Object.keys(data1));
    const homes = data1.homes || [];
    console.log(`Total homes: ${homes.length}`);
    const online = homes.filter(h => h.online || h.atHome);
    console.log(`Homes online / atHome: ${online.length}`);
    if (online.length > 0) {
      console.log("Sample online home:", JSON.stringify(online[0], null, 2));
    }
  } else {
    console.log("res1 failed:", res1.status);
  }

  console.log("\nFetching /api/world ...");
  const res2 = await fetch("https://lagoslife.app/api/world", {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({})
  });
  if (res2.ok) {
    const data2 = await res2.json();
    console.log("data2 keys:", Object.keys(data2));
    console.log(`data2.online: ${data2.online}`);
    console.log(`data2.guests: ${data2.guests?.length}`);
    console.log(`data2.players: ${data2.players?.length}`);
  }

  console.log("\nFetching /api/gov?full=1 ...");
  const res3 = await fetch("https://lagoslife.app/api/gov?full=1", { headers });
  if (res3.ok) {
    const data3 = await res3.json();
    console.log("data3 keys:", Object.keys(data3));
    console.log("candidates:", data3.candidates?.length);
    console.log("governor:", data3.governor?.username, data3.governor?.name);
  }
}

test();
