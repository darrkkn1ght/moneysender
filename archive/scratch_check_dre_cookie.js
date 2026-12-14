import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const dre = accounts.find(a => a.user === "Kvngdre" || a.id === "acc_5");

async function checkDre() {
  console.log("Checking Kvngdre auth status with cookie in accounts.json...");
  try {
    const res = await fetch("https://lagoslife.app/api/auth/me", {
      headers: {
        cookie: dre.cookie,
        accept: "application/json",
        "user-agent": "Mozilla/5.0"
      }
    });
    console.log("Status:", res.status);
    const data = await res.json();
    console.log("Response:", data);
  } catch (e) {
    console.error("Error:", e.message);
  }
}

checkDre();
