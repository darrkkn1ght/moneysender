import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const STATE_FILE = "./trio_airdrop_1500b_state.json";
const LOG_FILE = "./trio_airdrop_1500b.log";

const CHUNK_SIZE = 10_000_000_000; // 10B per transaction
const BUDGET_PER_ACCOUNT = 500_000_000_000; // 500B each (Total 1.5 Trillion)
const DELAY_MS = 25_500; // 25.5s delay per account
const RETRY_DELAY_MS = 6_000;
const MILES_PIN = "4343";

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + "\n");
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return {
      kvngdre: { spent: 0, txCount: 0, history: [] },
      blaq: { spent: 0, txCount: 0, history: [] },
      miles: { spent: 0, txCount: 0, history: [] }
    };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendTransaction(cookie, targetId, amount, pin = null) {
  const idempotencyKey = crypto.randomUUID();
  const body = { to: targetId, amount };
  if (pin) body.pin = pin;

  try {
    const resp = await fetch("https://lagoslife.app/api/send", {
      method: "POST",
      headers: {
        "cookie": cookie,
        "content-type": "application/json",
        "accept": "application/json",
        "idempotency-key": idempotencyKey,
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify(body)
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  } catch (err) {
    return { status: 0, error: err.message || String(err) };
  }
}

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// Load candidate pool from party guests, active contacts, and messages
async function buildCandidatePool(accounts, fleetUids) {
  const poolMap = new Map();

  // 1. Party guests from room
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");
  if (miles) {
    try {
      const res = await fetch(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`, {
        headers: { cookie: miles.cookie, accept: "application/json" }
      });
      if (res.ok) {
        const data = await res.json();
        for (const m of (data.messages || [])) {
          if (m.from && !fleetUids.has(m.from)) {
            poolMap.set(m.from, { id: m.from, username: m.username || "" });
          }
        }
      }
    } catch {}
  }

  // 2. Active online contacts from inbox
  for (const acc of accounts) {
    if (!acc.cookie) continue;
    try {
      const res = await fetch("https://lagoslife.app/api/messages", {
        headers: { cookie: acc.cookie, accept: "application/json" }
      });
      if (res.ok) {
        const data = await res.json();
        for (const t of (data.threads || [])) {
          if (t.id && !fleetUids.has(t.id)) {
            if (!poolMap.has(t.id)) {
              poolMap.set(t.id, { id: t.id, username: t.username || t.name || "" });
            }
          }
        }
      }
    } catch {}
  }

  // 3. Known contacts from all_contacts_combined.json
  try {
    const saved = JSON.parse(fs.readFileSync("./all_contacts_combined.json", "utf8"));
    for (const c of saved) {
      if (c.id && !fleetUids.has(c.id)) {
        if (!poolMap.has(c.id)) {
          poolMap.set(c.id, { id: c.id, username: (c.username || c.name || "").replace(/^@/, "") });
        }
      }
    }
  } catch {}

  const pool = [...poolMap.values()];
  log(`📋 Loaded candidate pool of ${pool.length} real players.`);
  return shuffleArray(pool);
}

// Shared recipient index with thread safety
class RecipientQueue {
  constructor(candidates) {
    this.candidates = candidates;
    this.currentIndex = 0;
  }
  getNext() {
    if (this.candidates.length === 0) return null;
    const recipient = this.candidates[this.currentIndex % this.candidates.length];
    this.currentIndex++;
    return recipient;
  }
}

async function runWorker(accountKey, accountInfo, pin, queue, state) {
  const targetBudget = BUDGET_PER_ACCOUNT;
  const accState = state[accountKey];

  log(`🚀 [${accountInfo.name}] Worker started! Target: ₦${(targetBudget / 1e9).toFixed(0)}B (Spent so far: ₦${(accState.spent / 1e9).toFixed(0)}B)`);

  while (accState.spent < targetBudget) {
    const recipient = queue.getNext();
    if (!recipient) {
      log(`⚠️ [${accountInfo.name}] No recipients available. Sleeping 10s...`);
      await sleep(10000);
      continue;
    }

    const tag = recipient.username ? `@${recipient.username}` : recipient.id;
    const amount = Math.min(CHUNK_SIZE, targetBudget - accState.spent);

    log(`💸 [${accountInfo.name}] Sending ₦${(amount / 1e9).toFixed(0)}B to ${tag} (${recipient.id})...`);

    let attempts = 0;
    while (attempts < 6) {
      attempts++;
      const res = await sendTransaction(accountInfo.cookie, recipient.id, amount, pin);

      if (res.status === 200) {
        accState.spent += amount;
        accState.txCount++;
        accState.history.push({
          to: recipient.id,
          username: recipient.username,
          amount,
          txId: res.data?.id,
          at: Date.now()
        });
        saveState(state);

        log(`   ✅ [${accountInfo.name}] 10.00B DELIVERED to ${tag}! Progress: ₦${(accState.spent / 1e9).toFixed(0)}B / ₦500B (TX: ${res.data?.id || "ok"})`);

        if (accState.spent < targetBudget) {
          log(`   ⏳ [${accountInfo.name}] Waiting ${(DELAY_MS / 1000).toFixed(1)}s for next send...`);
          await sleep(DELAY_MS);
        }
        break;
      } else if (res.status === 429) {
        log(`   ⏳ [${accountInfo.name}] Rate limit (429). Waiting ${(RETRY_DELAY_MS / 1000)}s...`);
        await sleep(RETRY_DELAY_MS);
      } else {
        const errMsg = res.data?.error || JSON.stringify(res.data || res.error || "failed");
        log(`   ⚠️ [${accountInfo.name}] Failed (${res.status}): ${errMsg}`);
        if (res.status === 400 || res.status === 404) {
          log(`   ⏭️ [${accountInfo.name}] Skipping unsendable recipient ${tag}`);
          break;
        }
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  log(`🎉🎉 [${accountInfo.name}] Completed ₦500 Billion budget! Total TXs: ${accState.txCount}`);
}

async function main() {
  log("==================================================");
  log("🔥 1.5 TRILLION NAIRA TRIO AIRDROP TONIGHT 🔥");
  log("   👑 Miles Pete:      ₦500 Billion (PIN: 4343)");
  log("   ⚡ Kvngdre:         ₦500 Billion (No PIN)");
  log("   💎 Blaqsebastian:   ₦500 Billion (No PIN)");
  log("   💰 Total Airdrop:   ₦1,500,000,000,000 (1.5T)");
  log("==================================================");

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const miles = accounts.find(a => a.user === "milespete" || a.id === "acc_1");
  const blaq = accounts.find(a => a.user === "blaqsebastian" || a.id === "acc_2");
  const dre = accounts.find(a => a.user === "Kvngdre" || a.id === "acc_5");

  if (!miles || !blaq || !dre) {
    log("❌ Missing one of the required accounts!");
    process.exit(1);
  }

  const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));
  const candidates = await buildCandidatePool(accounts, fleetUids);
  const queue = new RecipientQueue(candidates);
  const state = loadState();

  // Wait for previous Miles Pete task to finish if it was running
  log("\n⏳ Checking if Miles Pete is ready for the trio pipeline...");
  await sleep(1500);

  // Launch Kvngdre and Blaq immediately, Miles waits for Round 2 to finish
  log("🚀 Launching pipelines in parallel!");
  const p1 = runWorker("kvngdre", dre, null, queue, state);
  const p2 = runWorker("blaq", blaq, null, queue, state);
  const p3 = (async () => {
    log("⏳ Miles Pete worker waiting for Round 2 to finish to avoid rate limit collisions...");
    while (true) {
      try {
        const r2State = JSON.parse(fs.readFileSync("./party_airdrop_round2_state.json", "utf8"));
        if ((r2State.sent || []).length >= 16) {
          log("✅ Round 2 finished! Miles Pete starting ₦500 Billion trio airdrop!");
          break;
        }
      } catch {}
      await sleep(10000);
    }
    return runWorker("miles", miles, MILES_PIN, queue, state);
  })();

  await Promise.all([p1, p2, p3]);

  log("\n==================================================");
  log("🎉🎉🎉 ALL 1.5 TRILLION DISTRIBUTED TONIGHT! 🎉🎉🎉");
  log(`   Kvngdre:       ₦${(state.kvngdre.spent / 1e9).toFixed(0)}B`);
  log(`   Blaqsebastian: ₦${(state.blaq.spent / 1e9).toFixed(0)}B`);
  log(`   Miles Pete:    ₦${(state.miles.spent / 1e9).toFixed(0)}B`);
  log("==================================================");
}

main().catch(err => {
  log("❌ Fatal error in trio airdrop: " + (err.stack || err));
  process.exit(1);
});
