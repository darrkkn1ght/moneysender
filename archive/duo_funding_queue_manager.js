import fs from "node:fs";
import crypto from "node:crypto";

const ACCOUNTS_FILE = "./data/accounts.json";
const QUEUE_STATE_FILE = "./duo_queue_status.json";
const QUEUE_LOG_FILE = "./duo_queue.log";

// All accounts queued for Duo funding (1.000 Trillion each)
const TARGET_QUEUE = [
  {
    username: "mr_who",
    uid: "d4f4aed94d6e491989cf",
    target: 1_000_000_000_000,
    monitorFile: "./balances_duo_mrwho_1t.json"
  },
  {
    username: "blaqdiamond",
    uid: "ad90bca228584ee9abb7",
    target: 1_000_000_000_000,
    stateFile: "./balances_duo_blaqdiamond_1t.json"
  },
  {
    username: "KURONOX",
    uid: "a62685dc667d402ebc32",
    target: 1_000_000_000_000,
    stateFile: "./balances_duo_kuronox_1t.json"
  },
  {
    username: "rezeeeee",
    uid: "820c0b7936564872bb43",
    target: 1_000_000_000_000,
    stateFile: "./balances_duo_rezeeeee_1t.json"
  }
];

const CHUNK = 10_000_000_000;         // 10B per tx
const DELAY_MS = 20_500;             // 20.5s turbo interval
const RAPID_RETRY_MS = 2_500;        // 2.5s quick retry on 429

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(QUEUE_LOG_FILE, line + "\n");
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadAccounts() {
  const raw = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
  const byUser = {};
  for (const acc of raw) {
    if (acc.user) byUser[acc.user.toLowerCase()] = acc;
  }
  return byUser;
}

function loadQueueState() {
  try {
    return JSON.parse(fs.readFileSync(QUEUE_STATE_FILE, "utf8"));
  } catch {
    return {
      startedAt: new Date().toISOString(),
      currentTargetIndex: 0,
      targets: TARGET_QUEUE.map(t => ({
        username: t.username,
        uid: t.uid,
        target: t.target,
        status: "pending",
        delivered: 0
      }))
    };
  }
}

function saveQueueState(state) {
  try {
    fs.writeFileSync(QUEUE_STATE_FILE, JSON.stringify(state, null, 2));
  } catch (e) {
    log(`⚠️ Error saving queue state: ${e.message}`);
  }
}

async function sendTransaction(cookie, targetId, amount) {
  const idempotencyKey = crypto.randomUUID();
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
      body: JSON.stringify({ to: targetId, amount })
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function fundTargetWithDuo(target) {
  const stateFile = target.stateFile || `./balances_duo_${target.username}_1t.json`;
  const allocations = {
    milespete: target.target / 2,
    princedavid: target.target / 2
  };

  let targetState;
  try {
    targetState = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  } catch {
    targetState = {
      targetId: target.uid,
      targetUsername: target.username,
      totalTarget: target.target,
      totalDelivered: 0,
      remaining: target.target,
      senders: {
        milespete: { target: allocations.milespete, sent: 0, txCount: 0, remaining: allocations.milespete },
        princedavid: { target: allocations.princedavid, sent: 0, txCount: 0, remaining: allocations.princedavid }
      }
    };
  }

  let saveLock = Promise.resolve();
  function saveTargetState(modifier) {
    saveLock = saveLock.then(() => {
      modifier(targetState);
      try {
        fs.writeFileSync(stateFile, JSON.stringify(targetState, null, 2));
      } catch (err) {
        log(`⚠️ State save error: ${err.message}`);
      }
    });
    return saveLock;
  }

  log(`\n======================================================`);
  log(`🌟 STARTING DUO FUNDING FOR: @${target.username} (${target.uid})`);
  log(`   Target: ₦${(target.target / 1e12).toFixed(3)}T (₦500B from milespete + ₦500B from princedavid)`);
  log(`======================================================\n`);

  async function runLeg(senderKey) {
    const legAlloc = allocations[senderKey];
    while (true) {
      const curSender = targetState.senders[senderKey];
      if (!curSender || curSender.sent >= curSender.target || curSender.remaining <= 0) {
        log(`🏆 [@${senderKey}] Completed leg of ₦${(legAlloc / 1e9).toFixed(0)}B for @${target.username}!`);
        break;
      }

      const txNumber = curSender.txCount + 1;
      const totalLegTxs = Math.ceil(legAlloc / CHUNK);
      const amount = Math.min(CHUNK, curSender.remaining);

      const accounts = loadAccounts();
      const acc = accounts[senderKey.toLowerCase()];
      if (!acc || !acc.cookie) {
        log(`❌ Missing credentials for ${senderKey}. Waiting 10s...`);
        await sleep(10000);
        continue;
      }

      log(`[${senderKey} #${txNumber}/${totalLegTxs}] Sending ₦${(amount / 1e9).toFixed(1)}B to @${target.username}...`);
      const res = await sendTransaction(acc.cookie, target.uid, amount);

      if (res.ok) {
        await saveTargetState(s => {
          const snd = s.senders[senderKey];
          snd.sent += amount;
          snd.txCount += 1;
          snd.remaining = Math.max(0, snd.target - snd.sent);
          s.totalDelivered = s.senders.milespete.sent + s.senders.princedavid.sent;
          s.remaining = Math.max(0, s.totalTarget - s.totalDelivered);
        });

        // Also update master queue state
        const qState = loadQueueState();
        const qTarget = qState.targets.find(t => t.username === target.username);
        if (qTarget) {
          qTarget.delivered = targetState.totalDelivered;
          saveQueueState(qState);
        }

        const pctLeg = ((targetState.senders[senderKey].sent / legAlloc) * 100).toFixed(1);
        const pctTotal = ((targetState.totalDelivered / target.target) * 100).toFixed(1);
        log(`✅ [@${senderKey} ➔ @${target.username}] Tx #${txNumber}: Sent ₦${(amount / 1e9).toFixed(1)}B | Leg: ${pctLeg}% | Total @${target.username}: ₦${(targetState.totalDelivered / 1e12).toFixed(3)}T (${pctTotal}%)`);

        if (targetState.senders[senderKey].remaining <= 0) {
          log(`🎉 Leg @${senderKey} fully delivered ₦${(legAlloc / 1e9).toFixed(0)}B!`);
          break;
        }

        await sleep(DELAY_MS);
      } else if (res.status === 429) {
        log(`⏳ [@${senderKey}] 429 Rate limit hit. Quick retry in ${(RAPID_RETRY_MS / 1000).toFixed(1)}s...`);
        await sleep(RAPID_RETRY_MS);
      } else {
        log(`⚠️ [@${senderKey}] HTTP ${res.status}: ${JSON.stringify(res.data || res.error)}. Retrying in 5s...`);
        await sleep(5000);
      }
    }
  }

  // Run both legs in parallel
  await Promise.all([runLeg("milespete"), runLeg("princedavid")]);
  log(`🎯 FINISHED FUNDING @${target.username}! Full ₦1.000T delivered!`);
}

async function main() {
  log(`🚀 DUO MASTER FUNDING QUEUE STARTED`);
  log(`===================================`);
  log(`Only @milespete and @princedavid will fund.`);
  log(`Kvngdre rule active: Kvngdre NEVER touches anyone except Danyeko.`);
  log(`Queue length: ${TARGET_QUEUE.length} accounts`);

  const qState = loadQueueState();

  for (let i = 0; i < TARGET_QUEUE.length; i++) {
    const target = TARGET_QUEUE[i];
    qState.currentTargetIndex = i;
    const item = qState.targets[i];

    if (item.status === "completed") {
      log(`⏩ Skipping @${target.username} (Already completed)`);
      continue;
    }

    item.status = "in_progress";
    saveQueueState(qState);

    // If target has a monitorFile (e.g. mr_who currently running in background)
    if (target.monitorFile) {
      log(`👀 Target 1: @${target.username} is currently being funded by active task. Monitoring ${target.monitorFile}...`);
      while (true) {
        try {
          if (fs.existsSync(target.monitorFile)) {
            const data = JSON.parse(fs.readFileSync(target.monitorFile, "utf8"));
            item.delivered = data.totalDelivered || 0;
            saveQueueState(qState);

            if (data.totalDelivered >= data.totalTarget || data.remaining <= 0) {
              log(`🎉 @${target.username} Duo funding is 100% COMPLETE! (₦${(data.totalDelivered / 1e12).toFixed(3)}T delivered)`);
              item.status = "completed";
              saveQueueState(qState);
              break;
            }
          }
        } catch {}
        await sleep(10000);
      }
    } else {
      // Execute Duo funding for this target
      await fundTargetWithDuo(target);
      item.status = "completed";
      item.delivered = target.target;
      saveQueueState(qState);
    }

    log(`✨ Completed queue item #${i + 1}/${TARGET_QUEUE.length}: @${target.username}`);
  }

  log(`\n🏆🏆 ALL QUEUED ACCOUNTS HAVE BEEN FULLY FUNDED TO ₦1.000T EACH BY THE DUO! 🏆🏆\n`);
}

main().catch(err => {
  log(`💥 Fatal Queue Manager error: ${err.stack || err.message}`);
});
