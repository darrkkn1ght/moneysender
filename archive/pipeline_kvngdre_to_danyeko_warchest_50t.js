import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const LOG_FILE = './kvngdre_to_danyeko_warchest_50t.log';
const STATE_FILE = './balances_kvngdre_to_danyeko_warchest_50t.json';

const CHUNK_AMOUNT = 100_000_000_000; // ₦100B
const TARGET_BALANCE = 50_000_000_000_000; // ₦50 Trillion target for Danyeko
const NOTE = "LLDC 50T Election War Chest 🏛️";

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {
      sender: "kvngdre",
      recipient: "danyeko",
      recipientUid: "0579690997144755a973",
      totalDelivered: 0,
      txCount: 0,
      status: "RUNNING"
    };
  }
}

function saveState(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch {}
}

async function getBalance(cookie) {
  try {
    const res = await fetch('https://lagoslife.app/api/save', {
      headers: { cookie, 'user-agent': 'Mozilla/5.0' }
    });
    if (res.ok) {
      const data = await res.json();
      return data.game?.money || 0;
    }
  } catch (e) {
    log('Balance check error: ' + e.message);
  }
  return null;
}

async function claimTransfers(cookie, username) {
  try {
    const res = await fetch('https://lagoslife.app/api/save', {
      method: 'PUT',
      headers: {
        cookie,
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0'
      },
      body: JSON.stringify({
        game: {
          lastActive: Date.now()
        }
      })
    });
    if (res.ok) {
      const bal = await getBalance(cookie);
      if (bal !== null) {
        log(`   📥 [@${username} Auto-Claimed] Liquid Balance: ₦${bal.toLocaleString()}`);
        return bal;
      }
    }
  } catch (e) {
    log(`Auto-claim error for ${username}: ${e.message}`);
  }
  return null;
}

async function sendChunk(senderCookie, recipientUid) {
  try {
    const res = await fetch('https://lagoslife.app/api/send', {
      method: 'POST',
      headers: {
        cookie: senderCookie,
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0'
      },
      body: JSON.stringify({
        to: recipientUid,
        amount: CHUNK_AMOUNT,
        note: NOTE
      })
    });

    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  } catch (e) {
    return { status: 0, ok: false, error: e.message };
  }
}

async function main() {
  log('========================================================================');
  log('🏛️ LLDC ₦50 TRILLION WAR CHEST FUNDING PIPELINE');
  log('   Sender:    @kvngdre (Treasury)');
  log('   Receiver:  @danyeko (Campaign Distributor)');
  log('   Chunk:     ₦100 Billion per transaction');
  log('   Goal:      ₦50 Trillion Liquid Balance on @danyeko');
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const dre = accounts.find(a => a.user.toLowerCase() === 'kvngdre');
  const danyeko = accounts.find(a => a.user.toLowerCase() === 'danyeko');

  if (!dre || !danyeko) {
    log('❌ Required accounts not found in data/accounts.json!');
    process.exit(1);
  }

  const danyekoUid = danyeko.uid || "0579690997144755a973";
  const state = loadState();

  let danyekoBal = await getBalance(danyeko.cookie);
  let dreBal = await getBalance(dre.cookie);
  log(`📊 Initial Balances:`);
  log(`   @kvngdre: ₦${dreBal?.toLocaleString() || 'unknown'}`);
  log(`   @danyeko: ₦${danyekoBal?.toLocaleString() || 'unknown'}`);

  while (true) {
    // Check if target reached
    danyekoBal = await getBalance(danyeko.cookie);
    if (danyekoBal !== null && danyekoBal >= TARGET_BALANCE) {
      log(`\n🎉 TARGET REACHED! @danyeko balance is ₦${danyekoBal.toLocaleString()} (>= ₦50T).`);
      state.status = "COMPLETED";
      saveState(state);
      break;
    }

    const needed = TARGET_BALANCE - (danyekoBal || 0);
    log(`[Tx #${state.txCount + 1}] Firing ₦100B from @kvngdre ➔ @danyeko (Need ~₦${(needed / 1e12).toFixed(2)}T more)...`);

    let sent = false;
    let attempts = 0;

    while (!sent) {
      attempts++;
      const res = await sendChunk(dre.cookie, danyekoUid);

      if (res.ok) {
        state.totalDelivered += CHUNK_AMOUNT;
        state.txCount += 1;
        saveState(state);
        log(`✅ [Tx #${state.txCount}] ₦100B landed! Total War Chest Sent: ₦${(state.totalDelivered / 1e12).toFixed(3)}T`);
        sent = true;
      } else if (res.status === 429) {
        log(`⏳ [@kvngdre] Rate limit (429) hit. Rapid re-check in 2.5s...`);
        await sleep(2500);
      } else if (res.status === 401) {
        log(`❌ [@kvngdre] Session expired (401). Pipeline halted.`);
        state.status = "PAUSED_AUTH";
        saveState(state);
        process.exit(1);
      } else {
        log(`⚠️ Send failed (${res.status}): ${JSON.stringify(res.data || res.error)}. Retrying in 5s...`);
        await sleep(5000);
      }
    }

    // Cooldown and claim
    log(`⏳ Turbo cooldown 20.5s...`);
    await sleep(3500);
    await claimTransfers(danyeko.cookie, 'danyeko');
    await sleep(17000);
  }

  log('🏆 War chest funding pipeline finished successfully!');
}

main().catch(e => {
  log(`Fatal error: ${e.stack || e}`);
});
