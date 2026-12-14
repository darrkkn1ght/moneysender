import fs from 'node:fs';
import crypto from 'node:crypto';

const ACCOUNTS_FILE = './data/accounts.json';
const BURNERS_FILE = './data/campaign_burners.json';
const STATE_FILE = './balances_burners_1t_state.json';
const LOG_FILE = './fund_all_burners_1t.log';

const TARGET_PER_BURNER = 1_000_000_000_000; // ₦1 Trillion per burner
const CHUNK_AMOUNT = 100_000_000_000;       // ₦100 Billion per tx
const DELAY_MS = 20_500;                    // 20.5s turbo interval
const RETRY_MS = 2_500;

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadState(burners) {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    const s = {
      totalFunded: 0,
      burners: {}
    };
    for (const b of burners) {
      s.burners[b.user] = {
        uid: b.uid,
        delivered: 0,
        txCount: 0,
        target: TARGET_PER_BURNER,
        done: false
      };
    }
    return s;
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendTransaction(cookie, targetUid, amount) {
  const idempotencyKey = crypto.randomUUID();
  try {
    const resp = await fetch('https://lagoslife.app/api/send', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'idempotency-key': idempotencyKey,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({
        to: targetUid,
        amount,
        note: 'LLDC Campaign War Chest 🏛️'
      })
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function claimPending(cookie) {
  try {
    const res = await fetch('https://lagoslife.app/api/family', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0'
      },
      body: JSON.stringify({ action: 'claim' })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function checkBalance(cookie) {
  try {
    const res = await fetch('https://lagoslife.app/api/save', {
      headers: { cookie, 'user-agent': 'Mozilla/5.0' }
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      return Number(data.game?.money || 0);
    }
  } catch {}
  return 0;
}

async function runFundingWorker(sender, assignedBurners, state) {
  log(`👷 [Funder @${sender.user}] Activated to fund ${assignedBurners.length} burners with ₦1T each...`);

  for (const burner of assignedBurners) {
    const bState = state.burners[burner.user];
    if (bState.done || bState.delivered >= TARGET_PER_BURNER) {
      log(`   [@${burner.user}] Already completed (Delivered: ₦${(bState.delivered / 1e12).toFixed(2)}T).`);
      continue;
    }

    log(`\n🎯 [@${sender.user}] Funding Burner @${burner.user} (Delivered: ₦${(bState.delivered / 1e12).toFixed(2)}T / ₦1.00T)...`);

    while (bState.delivered < TARGET_PER_BURNER) {
      const remainingForBurner = TARGET_PER_BURNER - bState.delivered;
      const sendAmt = Math.min(CHUNK_AMOUNT, remainingForBurner);

      let sent = false;
      while (!sent) {
        const res = await sendTransaction(sender.cookie, burner.uid, sendAmt);
        if (res.ok) {
          bState.delivered += sendAmt;
          bState.txCount++;
          state.totalFunded += sendAmt;
          saveState(state);
          log(`✅ [@${sender.user} ➔ @${burner.user}] Landed ₦${(sendAmt / 1e9).toFixed(0)}B! Burner Total: ₦${(bState.delivered / 1e12).toFixed(2)}T / ₦1.00T`);
          sent = true;
        } else if (res.status === 429) {
          log(`⏳ [@${sender.user}] Rate limit (429). Rapid re-check in ${RETRY_MS / 1000}s...`);
          await sleep(RETRY_MS);
        } else {
          log(`⚠️ [@${sender.user}] Send failed (${res.status}): ${JSON.stringify(res.data || res.error)}. Retrying in 5s...`);
          await sleep(5000);
        }
      }

      // Claim immediately on the burner account
      await claimPending(burner.cookie);

      if (bState.delivered >= TARGET_PER_BURNER) {
        bState.done = true;
        saveState(state);
        const finalBal = await checkBalance(burner.cookie);
        log(`🏆 [@${burner.user}] ₦1 TRILLION WAR CHEST ACHIEVED! Liquid Balance: ₦${finalBal.toLocaleString()}`);
        break;
      }

      // Safe turbo interval
      await sleep(DELAY_MS);
    }
  }

  log(`🏁 [Funder @${sender.user}] Completed all assigned burner fundings!`);
}

async function main() {
  log('========================================================================');
  log('🏛️ MULTI-SENDER BURNER ₦1 TRILLION WAR CHEST FUNDING ENGINE');
  log('   TARGET: ₦1,000,000,000,000 (1 Trillion) per Burner Account');
  log('   RULE: NO KING DRE (Kvngdre 100% Excluded)');
  log('   Senders: @danyeko, @milespete, @princedavid');
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const burners = JSON.parse(fs.readFileSync(BURNERS_FILE, 'utf8'));

  // Ensure Kvngdre is strictly excluded
  const senders = accounts.filter(a => ['danyeko', 'milespete', 'princedavid'].includes(a.user.toLowerCase()));
  log(`👥 Active Funder Accounts: ${senders.map(s => `@${s.user}`).join(', ')} (Kvngdre strictly excluded)`);

  const state = loadState(burners);

  // Check initial burner status
  for (const b of burners) {
    const curBal = await checkBalance(b.cookie);
    if (curBal >= TARGET_PER_BURNER) {
      state.burners[b.user].delivered = TARGET_PER_BURNER;
      state.burners[b.user].done = true;
    } else if (curBal >= 100_000_000_000 && state.burners[b.user].delivered === 0) {
      state.burners[b.user].delivered = 100_000_000_000;
      state.burners[b.user].txCount = 1;
    }
  }
  saveState(state);

  // Partition the 10 burners across the 3 senders for parallel execution
  // Danyeko: Burners 1, 2, 3, 4 (4 Trillion)
  // Milespete: Burners 5, 6, 7 (3 Trillion)
  // PrinceDavid: Burners 8, 9, 10 (3 Trillion)
  const danyekoBurners = burners.slice(0, 4);
  const milesBurners = burners.slice(4, 7);
  const princeBurners = burners.slice(7, 10);

  const danyekoAcc = senders.find(s => s.user === 'danyeko');
  const milesAcc = senders.find(s => s.user === 'milespete');
  const princeAcc = senders.find(s => s.user === 'princedavid');

  const workers = [];
  if (danyekoAcc) workers.push(runFundingWorker(danyekoAcc, danyekoBurners, state));
  if (milesAcc) workers.push(runFundingWorker(milesAcc, milesBurners, state));
  if (princeAcc) workers.push(runFundingWorker(princeAcc, princeBurners, state));

  log(`🚀 Launching 3 parallel funding pipelines...`);
  await Promise.all(workers);

  log('\n🎉 ALL 10 BURNER ACCOUNTS HAVE BEEN FUNDED WITH ₦1 TRILLION EACH!');
}

main().catch(err => {
  log(`❌ Fatal funding error: ${err.stack || err}`);
});
