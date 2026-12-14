import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

async function check() {
  const res = await fetch("https://lagoslife.app/api/save", {
    headers: { cookie: miles.cookie, accept: "application/json" }
  });
  if (res.ok) {
    const data = await res.json();
    const t = data.game?.time || 0;
    const hour = Math.floor((t % 1440) / 60);
    const min = Math.floor(t % 60);
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const day = days[Math.floor(t / 1440) % 7];
    const ampm = hour >= 12 ? "PM" : "AM";
    const h12 = hour % 12 || 12;
    console.log(`In-game time: ${day} · ${h12}:${min.toString().padStart(2, "0")} ${ampm}`);
  }
}

check();
