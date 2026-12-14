import fs from "node:fs";
import crypto from "node:crypto";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const blaq = accounts.find(a => a.user === "blaqsebastian");

async function check() {
  const res = await fetch("https://lagoslife.app/api/send", {
    method: "POST",
    headers: {
      "cookie": blaq.cookie,
      "content-type": "application/json",
      "accept": "application/json",
      "idempotency-key": crypto.randomUUID(),
      "user-agent": "Mozilla/5.0"
    },
    body: JSON.stringify({ to: "bc745837935d45efbf47", amount: 1000 })
  });
  const data = await res.json().catch(() => ({}));
  console.log("Blaq send result:", res.status, data);
}

check();
