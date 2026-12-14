import fs from "node:fs";
import crypto from "node:crypto";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");
const blaq = accounts.find(a => a.user === "blaqsebastian" || a.id === "acc_2");
const dre = accounts.find(a => a.user === "Kvngdre" || a.id === "acc_5");

async function testSend(name, cookie, body) {
  try {
    const res = await fetch("https://lagoslife.app/api/send", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "idempotency-key": crypto.randomUUID(),
        "user-agent": "Mozilla/5.0"
      },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    console.log(`[${name}] status: ${res.status}`, data);
  } catch (e) {
    console.log(`[${name}] error:`, e.message);
  }
}

async function run() {
  console.log("--- Test 1: Miles Pete with pin: '2026' ---");
  await testSend("Miles Pete (pin 2026)", miles.cookie, { to: blaq.uid, amount: 1000, pin: "2026" });

  console.log("--- Test 2: Miles Pete with pin: 2026 (number) ---");
  await testSend("Miles Pete (pin number 2026)", miles.cookie, { to: blaq.uid, amount: 1000, pin: 2026 });

  console.log("--- Test 3: Miles Pete with transactionPin: '2026' ---");
  await testSend("Miles Pete (transactionPin 2026)", miles.cookie, { to: blaq.uid, amount: 1000, transactionPin: "2026" });

  console.log("--- Test 4: Blaqsebastian (acc_2) without pin ---");
  await testSend("Blaqsebastian", blaq.cookie, { to: miles.uid, amount: 1000 });

  console.log("--- Test 5: Kvngdre (acc_5) without pin ---");
  await testSend("Kvngdre", dre.cookie, { to: miles.uid, amount: 1000 });
}

run();
