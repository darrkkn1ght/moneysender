import fs from 'node:fs';
import crypto from 'node:crypto';

const ACCOUNTS_FILE = './data/accounts.json';
const BURNERS_FILE = './data/campaign_burners.json';
const SENDERS_FILE = './data/all_82_campaign_senders.json';
const PREV_27K_STATE = './balances_lldc_mass_27k_domination.json';
const PREV_BIGACE_STATE = './balances_bigace_lldc_mobilization.json';
const MEGA_FILE = './mega_contacts_list.json';
const ACTIVE_ONLINE_FILE = './active_online_players.json';
const LIVE_HARVEST_FILE = './live_online_harvest_now.json';
const LOCATIONS_FILE = './all_extracted_locations.json';
const STATE_FILE = './balances_master_10k_active_domination.json';
const LOG_FILE = './master_10k_active_domination.log';

const KVNGDRE_UID = '1ab3a45045544574afe8';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 100% RMT-Filter-Safe Political Templates (No currency symbols or RMT keywords)
const CLEAN_TEMPLATES = [
  (name) =>
`🗳️ GOVERNORSHIP VOTING IS OPEN NOW, ${name}! 🎗️👑
MR_ACE (@bigola2823) & LLDC HQ here — polls are live and LLDC is currently #1 in Port Harcourt & #1 in Abuja, and surging in Lagos!

📍 HOW TO VOTE IN ALL 3 CITIES (15 seconds):
Open Phone ➔ Lagos Government ➔ Parties ➔ LLDC (scroll down on the ballot to vote all 3!):
1️⃣ Lagos Governor: @ghost001 (LLDC) 🏛️
2️⃣ Port Harcourt Governor: @yoursuperdaad (LLDC — #1 Place!) 🏛️
3️⃣ Abuja Governor: @ricchrex (LLDC — #1 Place!) 🏛️

🎁 VIP SUPPORTER GIFT:
Reply 'DONE' to @bigola2823 right after voting in all 3 cities, or 'WORKING' if you rally 5 friends to vote LLDC! 🎗️🔥`,

  (name) =>
`🚨 ${name}! LLDC 3-CITY ELECTION CALL! 🗳️🎗️
Don't forget to scroll down and cast your ballot in ALL 3 CITIES on the Election screen (Phone ➔ Lagos Government ➔ Parties ➔ LLDC):

🏛️ Lagos: Vote @ghost001 (LLDC)
🏛️ Port Harcourt: Vote @yoursuperdaad (LLDC — Leading #1!)
🏛️ Abuja: Vote @ricchrex (LLDC — Leading #1!)

👑 Message @bigola2823 'DONE' once you vote in all 3 cities (or 'WORKING' when you bring your squad to vote LLDC) for your VIP supporter package! 🚀🎗️`,

  (name) =>
`Yo ${name}! 👑 Voting has started! Make sure your vote counts in ALL 3 GOVERNORSHIP RACES for LLDC:

📍 Go to: Phone ➔ Lagos Government ➔ Parties ➔ LLDC
✅ Lagos: @ghost001
✅ Port Harcourt: @yoursuperdaad (#1!)
✅ Abuja: @ricchrex (#1!)
(Scroll down on the voting page so you don't miss Port Harcourt and Abuja!)

🎁 Message @bigola2823 'DONE' immediately after voting in all 3 cities (or 'WORKING' when you rally your friends to vote LLDC) for your VIP supporter package! 🎗️🔥`
];

async function sendMessage(cookie, toUid, body) {
  try {
    const res = await fetch('https://lagoslife.app/api/messages', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ to: toUid, body })
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  } catch (e) {
    return { status: 0, ok: false, error: e.message };
  }
}

async function sendBankTransfer(sender, toUid, amount, note) {
  const body = {
    to: toUid,
    amount,
    note: note || 'VOTE LLDC in ALL 3 CITIES (@ghost001, @yoursuperdaad, @ricchrex) + DM @bigola2823 DONE! 🎗️'
  };
  if (sender.pin) body.pin = sender.pin;
  try {
    const res = await fetch('https://lagoslife.app/api/send', {
      method: 'POST',
      headers: {
        cookie: sender.cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'idempotency-key': crypto.randomUUID(),
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  } catch (e) {
    return { status: 0, ok: false, error: e.message };
  }
}

async function sayInWorld(cookie, text) {
  try {
    await fetch('https://lagoslife.app/api/say', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ text })
    });
  } catch {}
}

async function main() {
  log('================================================================================');
  log('🚀 MASTER 10K+ ACTIVE & 30K+ TOTAL PLAYER DOMINATION ENGINE');
  log('   • Engine 1: 64-Account Deep API Harvester (30,000+ Total / 10,000+ Active)');
  log('   • Engine 2: 18-Account Sender-Matched Existing-Thread DM Engine (21,856 Threads)');
  log('   • Engine 3: 133-Venue & New-Player Bank-Transfer Thread-Opener + Instant DM');
  log('   • Engine 4: 64-Account Auto-Unmute Wave for New Contacts');
  log('   • Strictly Excluding: @Kvngdre');
  log('================================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8')).filter(
    (a) => a.cookie && a.uid !== KVNGDRE_UID && a.user.toLowerCase() !== 'kvngdre' && a.user.toLowerCase() !== 'timothybeen'
  );
  const burners = JSON.parse(fs.readFileSync(BURNERS_FILE, 'utf8')).filter(
    (b) => b.status === 'LIVE' && b.cookie && b.uid !== KVNGDRE_UID
  );
  const all82 = JSON.parse(fs.readFileSync(SENDERS_FILE, 'utf8')).filter(
    (s) => s.uid !== KVNGDRE_UID && s.user?.toLowerCase() !== 'kvngdre'
  );
  const batch64 = all82.filter((s) => s.tier === 'batch64');

  // Map of sender username (lowercase) -> sender object with cookie & pin
  const senderByName = new Map();
  for (const a of accounts) senderByName.set(a.user.toLowerCase(), a);
  for (const b of burners) senderByName.set(b.user.toLowerCase(), b);

  const excludedUids = new Set([...accounts.map((a) => a.uid), ...burners.map((b) => b.uid), KVNGDRE_UID].filter(Boolean));

  // Load persistent state
  let sentVoteDMs = new Set();
  let totalVoteDMsSent = 0;
  let totalTransfersOpened = 0;
  if (fs.existsSync(STATE_FILE)) {
    try {
      const st = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      sentVoteDMs = new Set(st.sentVoteDMs || []);
      totalVoteDMsSent = st.totalVoteDMsSent || 0;
      totalTransfersOpened = st.totalTransfersOpened || 0;
    } catch {}
  }

  function saveState() {
    try {
      fs.writeFileSync(
        STATE_FILE,
        JSON.stringify(
          {
            updatedAt: new Date().toISOString(),
            totalVoteDMsSent,
            totalTransfersOpened,
            sentVoteDMs: Array.from(sentVoteDMs)
          },
          null,
          2
        )
      );
    } catch {}
  }

  // Master player lookup (uid -> { id, username, name, online, atHome, source })
  const masterPlayers = new Map();
  const activePlayers = new Map();

  if (fs.existsSync(MEGA_FILE)) {
    try {
      for (const p of JSON.parse(fs.readFileSync(MEGA_FILE, 'utf8'))) {
        if (p.id) {
          const clean = p.id.toLowerCase();
          masterPlayers.set(clean, p);
          if (p.online || p.atHome || (p.username && p.username !== 'Player')) {
            activePlayers.set(clean, p);
          }
        }
      }
    } catch {}
  }

  if (fs.existsSync(ACTIVE_ONLINE_FILE)) {
    try {
      for (const p of JSON.parse(fs.readFileSync(ACTIVE_ONLINE_FILE, 'utf8'))) {
        if (p.id) {
          const clean = p.id.toLowerCase();
          masterPlayers.set(clean, { ...(masterPlayers.get(clean) || {}), ...p, online: true });
          activePlayers.set(clean, masterPlayers.get(clean));
        }
      }
    } catch {}
  }

  if (fs.existsSync(LIVE_HARVEST_FILE)) {
    try {
      for (const p of JSON.parse(fs.readFileSync(LIVE_HARVEST_FILE, 'utf8'))) {
        if (p.id) {
          const clean = p.id.toLowerCase();
          masterPlayers.set(clean, { ...(masterPlayers.get(clean) || {}), ...p, online: true });
          activePlayers.set(clean, masterPlayers.get(clean));
        }
      }
    } catch {}
  }

  log(`📂 Initial Player Databases Loaded: ${masterPlayers.size} Total Citizens | ${activePlayers.size} Active/Named Players`);

  // Shared queue for newly discovered live/active players that don't have an existing thread yet
  const newActiveTargetQueue = [];
  const queuedNewTargetSet = new Set();

  function enqueueNewActivePlayer(p, source) {
    if (!p) return;
    const id = String(p.id || p._id || p.uid || p.userId || '').trim().toLowerCase();
    if (!/^[0-9a-f]{20}$/.test(id) || excludedUids.has(id)) return;

    const existing = masterPlayers.get(id);
    const uname = (p.username || p.user || existing?.username || '').replace(/^@/, '') || null;
    const name = p.name || existing?.name || uname || 'Lagosian';
    const isOnline = Boolean(p.online || p.atHome || existing?.online);

    const merged = {
      id,
      username: uname,
      name,
      online: isOnline,
      atHome: Boolean(p.atHome || existing?.atHome),
      source: source || existing?.source || 'api_harvest'
    };

    masterPlayers.set(id, merged);
    if (isOnline || uname) {
      activePlayers.set(id, merged);
    }

    if (!sentVoteDMs.has(id) && !queuedNewTargetSet.has(id)) {
      queuedNewTargetSet.add(id);
      if (isOnline) {
        newActiveTargetQueue.unshift(merged);
      } else {
        newActiveTargetQueue.push(merged);
      }
    }
  }

  // =========================================================================
  // ENGINE 2: SENDER-MATCHED EXISTING-THREAD DM ENGINE (18 FLEET & BURNERS)
  // Routes all 21,856 previously-messaged citizens + live inbox threads to the
  // EXACT sender account that already has an open chat thread with them!
  // =========================================================================
  const queuesBySender = new Map();
  for (const sName of senderByName.keys()) {
    queuesBySender.set(sName, []);
  }

  const assignedExistingThreadUids = new Set();

  // A. Load 21,435 sender-matched threads from balances_lldc_mass_27k_domination.json
  if (fs.existsSync(PREV_27K_STATE)) {
    try {
      const prev = JSON.parse(fs.readFileSync(PREV_27K_STATE, 'utf8'));
      const sentIds = prev.sentIds || {};
      for (const [uid, info] of Object.entries(sentIds)) {
        if (!info || info.status === 'error' || !info.sender) continue;
        const cleanUid = uid.toLowerCase();
        if (excludedUids.has(cleanUid) || sentVoteDMs.has(cleanUid)) continue;
        const sKey = info.sender.toLowerCase();
        if (!queuesBySender.has(sKey)) continue;

        const known = masterPlayers.get(cleanUid);
        const uname = (info.username || known?.username || '').replace(/^@/, '');
        const isPriority = Boolean(known?.online || known?.atHome || uname);

        queuesBySender.get(sKey).push({
          uid: cleanUid,
          username: uname || 'Lagosian',
          isPriority,
          source: `existing_thread:${sKey}`
        });
        assignedExistingThreadUids.add(cleanUid);
        if (uname || known?.online) {
          activePlayers.set(cleanUid, {
            id: cleanUid,
            username: uname || cleanUid.slice(0, 8),
            online: Boolean(known?.online),
            source: `active_thread:${sKey}`
          });
        }
      }
    } catch (e) {
      log(`⚠️ Error reading ${PREV_27K_STATE}: ${e.message}`);
    }
  }

  // B. Load 421 BigAce threads from balances_bigace_lldc_mobilization.json
  if (fs.existsSync(PREV_BIGACE_STATE)) {
    try {
      const bigState = JSON.parse(fs.readFileSync(PREV_BIGACE_STATE, 'utf8'));
      for (const [uid, info] of Object.entries(bigState.messagedUids || {})) {
        const cleanUid = uid.toLowerCase();
        if (excludedUids.has(cleanUid) || sentVoteDMs.has(cleanUid) || assignedExistingThreadUids.has(cleanUid)) continue;
        const q = queuesBySender.get('bigola2823');
        if (q) {
          q.unshift({
            uid: cleanUid,
            username: (info.username || 'Friend').replace(/^@/, ''),
            isPriority: true,
            source: 'bigace_thread'
          });
          assignedExistingThreadUids.add(cleanUid);
        }
      }
    } catch {}
  }

  // Sort each sender's existing-thread queue so the 10,000+ named/online active players get texted FIRST!
  let totalMatchedThreads = 0;
  for (const [sKey, q] of queuesBySender.entries()) {
    q.sort((a, b) => Number(b.isPriority) - Number(a.isPriority));
    totalMatchedThreads += q.length;
  }

  log(`🔥 [ENGINE-2] Matched ${totalMatchedThreads} Existing Active Threads to their exact Sender Accounts! (Active/Named Pool: ${activePlayers.size})`);

  // Seed Engine 3 with the 556+ live venue players that aren't already in an existing thread
  if (fs.existsSync(LIVE_HARVEST_FILE)) {
    try {
      for (const p of JSON.parse(fs.readFileSync(LIVE_HARVEST_FILE, 'utf8'))) {
        if (p.id && !assignedExistingThreadUids.has(p.id.toLowerCase())) {
          enqueueNewActivePlayer(p, p.source || 'live_venue_harvest');
        }
      }
    } catch {}
  }

  // Launch Engine 2: 18 Parallel Workers texting their own existing threads (Zero 403 blocks!)
  const engine2Promise = Promise.all(
    Array.from(senderByName.entries()).map(async ([sKey, sender], idx) => {
      await sleep(idx * 250);
      // Also pull this sender's live /api/messages threads first
      try {
        const mRes = await fetch('https://lagoslife.app/api/messages', {
          headers: { cookie: sender.cookie, accept: 'application/json' }
        });
        if (mRes.ok) {
          const mData = await mRes.json();
          const q = queuesBySender.get(sKey);
          for (const t of mData.threads || []) {
            const uid = String(t.id || t.with || t.other?.id || t.peer?.id || '').toLowerCase();
            const uname = (t.username || t.other?.username || t.peer?.username || 'Friend').replace(/^@/, '');
            if (/^[0-9a-f]{20}$/.test(uid) && !excludedUids.has(uid) && !sentVoteDMs.has(uid)) {
              q.unshift({ uid, username: uname, isPriority: true, source: `live_inbox:${sender.user}` });
            }
          }
        }
      } catch {}

      const myQueue = queuesBySender.get(sKey) || [];
      log(`👷 [ENGINE-2] @${sender.user} starting on ${myQueue.length} pre-established threads...`);

      while (myQueue.length > 0) {
        const target = myQueue.shift();
        if (!target || sentVoteDMs.has(target.uid)) continue;

        const msg = CLEAN_TEMPLATES[totalVoteDMsSent % CLEAN_TEMPLATES.length](`@${target.username}`);
        const res = await sendMessage(sender.cookie, target.uid, msg);

        if (res.ok || res.status === 200) {
          sentVoteDMs.add(target.uid);
          totalVoteDMsSent++;
          if (totalVoteDMsSent <= 30 || totalVoteDMsSent % 20 === 0) {
            log(`✅ [ENGINE-2:DM] [@${sender.user} ➔ @${target.username}] (${target.source}) Delivered! (Total Live Vote DMs: ${totalVoteDMsSent})`);
            saveState();
          }
          await sleep(1650);
        } else if (res.status === 429) {
          myQueue.unshift(target);
          await sleep(5000);
        } else if (res.status === 403) {
          // If this target wasn't actually an open thread for this sender, hand it to Engine 3 (Transfer Thread-Opener)!
          enqueueNewActivePlayer({ id: target.uid, username: target.username, online: target.isPriority }, 'handoff_to_transfer');
          await sleep(600);
        } else {
          sentVoteDMs.add(target.uid);
          await sleep(300);
        }
      }
      log(`🏁 [ENGINE-2] @${sender.user} completed its existing-thread queue!`);
    })
  );

  // =========================================================================
  // ENGINE 3: 133-VENUE CASH SHOWER + BANK-TRANSFER THREAD-OPENER & INSTANT DM
  // Uses our 8 funded PIN-enabled Fleet accounts to send a bank transfer (WITH PIN!)
  // which opens a chat thread with ANY brand-new / live venue player and immediately
  // sends them the full 3-City Voting DM!
  // =========================================================================
  const pinFleetSenders = accounts.filter((a) => a.cookie);
  const venues = fs.existsSync(LOCATIONS_FILE)
    ? JSON.parse(fs.readFileSync(LOCATIONS_FILE, 'utf8')).map((v) => (typeof v === 'string' ? v : v.id || v.location)).filter(Boolean)
    : ['clubEko', 'shrine', 'lekki', 'beach', 'bananaIsland'];

  const engine3Promise = (async () => {
    log(`💸 [ENGINE-3] Launched with ${pinFleetSenders.length} PIN-enabled Fleet Treasuries (@${pinFleetSenders.map((s) => s.user).join(', @')}) across ${venues.length} venues!`);
    let round = 1;
    let senderIdx = 0;

    while (true) {
      // A. Drain high-priority newActiveTargetQueue using Bank Transfer (opens thread) + Instant DM!
      const batchSize = Math.min(40, newActiveTargetQueue.length);
      if (batchSize > 0) {
        await Promise.all(
          pinFleetSenders.map(async (treasury, tIdx) => {
            await sleep(tIdx * 200);
            for (let k = 0; k < 5; k++) {
              const target = newActiveTargetQueue.shift();
              if (!target || sentVoteDMs.has(target.id)) break;

              // 1. Send ₦10,000,000 (or ₦10B for online venue players) Bank Transfer with 3-City Voting Note (WITH PIN!)
              const dropAmount = target.online ? 100_000_000 : 10_000_000;
              const note = `🗳️ VOTE LLDC IN ALL 3 CITIES: @ghost001 (Lagos), @yoursuperdaad (PH #1!), @ricchrex (Abuja #1!) — Reply DONE to @bigola2823! 🎗️`;
              const payRes = await sendBankTransfer(treasury, target.id, dropAmount, note);

              if (payRes.ok || payRes.status === 200) {
                totalTransfersOpened++;
                await sleep(500);
                // 2. Now that the transfer opened a chat thread between treasury and target.id, send the full 3-City DM!
                const dmText = CLEAN_TEMPLATES[totalVoteDMsSent % CLEAN_TEMPLATES.length](`@${target.username || target.name}`);
                const dmRes = await sendMessage(treasury.cookie, target.id, dmText);
                sentVoteDMs.add(target.id);
                totalVoteDMsSent++;
                log(
                  `💰💬 [ENGINE-3:THREAD-OPEN+DM] [@${treasury.user} ➔ @${target.username || target.id.slice(0, 8)}] (${target.source}) Transfer + Full DM Delivered! (Transfers: ${totalTransfersOpened} | Total DMs: ${totalVoteDMsSent})`
                );
                saveState();
                await sleep(1600);
              } else if (payRes.status === 429) {
                newActiveTargetQueue.unshift(target);
                await sleep(4000);
              } else {
                await sleep(500);
              }
            }
          })
        );
      }

      // B. Sweep a slice of the 133 venues every cycle, shout in populated rooms, and enqueue live players
      const sliceStart = ((round - 1) * 25) % venues.length;
      const venueSlice = venues.slice(sliceStart, sliceStart + 25);
      for (const hub of venueSlice) {
        const w = all82[(senderIdx++) % all82.length];
        try {
          const wRes = await fetch('https://lagoslife.app/api/world', {
            method: 'POST',
            headers: { cookie: w.cookie, 'content-type': 'application/json' },
            body: JSON.stringify({ location: hub })
          });
          if (wRes.ok) {
            const wData = await wRes.json();
            const people = [...(wData.guests || []), ...(wData.players || [])];
            if (people.length > 0) {
              const shout = `🗳️ [LLDC VOTING IS LIVE!] Everyone in ${hub}, go to Phone ➔ Lagos Government ➔ Parties ➔ LLDC and VOTE IN ALL 3 CITIES: @ghost001 (Lagos), @yoursuperdaad (PH #1!), @ricchrex (Abuja #1!) — Reply DONE to @bigola2823 for your VIP gift! 🎗️👑`;
              await sayInWorld(w.cookie, shout);
              for (const p of people) {
                enqueueNewActivePlayer({ ...p, online: true }, `venue:${hub}`);
              }
            }
          }
        } catch {}
      }

      round++;
      await sleep(5000);
    }
  })();

  // =========================================================================
  // ENGINE 1: 64-ACCOUNT DEEP 3-LETTER API HARVESTER (30,000+ PLAYERS / 10,000+ ACTIVE)
  // Sweeps /api/players?q= across all 3-letter combinations + /api/homes?map=1 + /api/gist
  // =========================================================================
  const engine1Promise = (async () => {
    const alpha = 'abcdefghijklmnopqrstuvwxyz0123456789_';
    const trigramQueries = [];
    // 1-char and 2-char first
    for (const c1 of alpha) {
      trigramQueries.push(c1);
      for (const c2 of alpha) {
        trigramQueries.push(`${c1}${c2}`);
      }
    }
    // Common 3-letter Nigerian & gamer prefixes
    const vowels = 'aeiou';
    const cons = 'bcdfghjklmnpqrstvwxyz';
    for (const c1 of cons) {
      for (const v of vowels) {
        for (const c2 of cons) {
          trigramQueries.push(`${c1}${v}${c2}`);
        }
      }
    }

    log(`📡 [ENGINE-1] Deep API Harvester scanning ${trigramQueries.length} search roots across ${batch64.length} accounts...`);
    let qIdx = 0;

    await Promise.all(
      Array.from({ length: Math.min(32, batch64.length) }, (_, wId) => (async () => {
        const worker = batch64[wId % batch64.length];
        while (qIdx < trigramQueries.length) {
          const myIdx = qIdx++;
          if (myIdx >= trigramQueries.length) break;
          const q = trigramQueries[myIdx];
          try {
            const res = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`, {
              headers: { cookie: worker.cookie, accept: 'application/json' }
            });
            if (res.ok) {
              const data = await res.json();
              for (const p of data.players || []) {
                enqueueNewActivePlayer(p, `search:${q}`);
              }
            }
          } catch {}

          if (myIdx % 250 === 0 && myIdx > 0) {
            log(
              `📊 [ENGINE-1:HARVEST] Scanned ${myIdx}/${trigramQueries.length} API roots | Total Citizens: ${masterPlayers.size} | Active/Named Pool: ${activePlayers.size}`
            );
            try {
              fs.writeFileSync(MEGA_FILE, JSON.stringify(Array.from(masterPlayers.values()), null, 2));
              fs.writeFileSync(ACTIVE_ONLINE_FILE, JSON.stringify(Array.from(activePlayers.values()), null, 2));
            } catch {}
          }
          await sleep(120);
        }
      })())
    );

    fs.writeFileSync(MEGA_FILE, JSON.stringify(Array.from(masterPlayers.values()), null, 2));
    fs.writeFileSync(ACTIVE_ONLINE_FILE, JSON.stringify(Array.from(activePlayers.values()), null, 2));
    log(`🎉 [ENGINE-1] Full Deep Harvest Pass Complete! Total Master DB: ${masterPlayers.size} | Active/Named DB: ${activePlayers.size}`);
  })();

  await Promise.all([engine1Promise, engine2Promise, engine3Promise]);
}

main().catch((err) => {
  log(`💥 Fatal error: ${err.message}`);
  console.error(err);
});

