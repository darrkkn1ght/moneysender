import fs from "node:fs";
import crypto from "node:crypto";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const target = "933ba08eb1d64901baf9"; // Debbielahot

async function test(acc, pin = null) {
  const body = { to: target, amount: 1000 };
  if (pin) body.pin = pin;

  try {
    const res = await fetch("https://lagoslife.app/api/send", {
      method: "POST",
      headers: {
        "cookie": acc.cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "idempotency-key": crypto.randomUUID(),
        "user-agent": "Mozilla/5.0"
      },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    console.log(`[${acc.name}] status: ${res.status}`, data);
    return res.status === 200;
  } catch (e) {
    console.log(`[${acc.name}] error:`, e.message);
    return false;
  }
}

async function run() {
  console.log("=== Testing Sender Accounts for 1T to Debbielahot ===");
  for (const acc of accounts) {
    if (acc.user === "milespete") {
      await test(acc, "4343");
    } else {
      await test(acc);
    }
    await new Promise(r => setTimeout(r, 1000));
  }
}

run();
