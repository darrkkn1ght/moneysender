import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

async function testVisit() {
  try {
    const resGet = await fetch("https://lagoslife.app/api/visit", { headers });
    console.log("GET /api/visit ->", resGet.status, await resGet.text());
  } catch (e) {
    console.log("GET error:", e.message);
  }

  try {
    const resPost = await fetch("https://lagoslife.app/api/visit", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ referrer: "", cookies: false })
    });
    console.log("POST /api/visit ->", resPost.status, await resPost.text());
  } catch (e) {
    console.log("POST error:", e.message);
  }
}

testVisit();
