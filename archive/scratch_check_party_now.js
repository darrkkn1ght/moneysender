import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");

const headers = {
  cookie: miles.cookie,
  accept: "application/json",
  "user-agent": "Mozilla/5.0"
};

async function check() {
  const meRes = await fetch("https://lagoslife.app/api/auth/me", { headers });
  if (meRes.ok) {
    const me = await meRes.json();
    console.log("Miles Pete auth/me:", me.user?.name, "(@ " + me.user?.username + ")");
    console.log("Current place:", me.user?.places);
  }

  const roomRes = await fetch(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`, { headers });
  console.log("Room status:", roomRes.status);
  if (roomRes.ok) {
    const room = await roomRes.json();
    console.log("Room guests:", room.guests?.length, "messages:", room.messages?.length);
  }
}

check();
