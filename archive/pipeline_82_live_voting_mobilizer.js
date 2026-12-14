import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const BURNERS_FILE = './data/campaign_burners.json';
const BATCH64_FILE = './data/batch_accounts_64_sessions.json';
const MERGED_82_FILE = './data/all_82_campaign_senders.json';
const STATE_FILE = './balances_82_live_voting_mobilizer.json';
const LOG_FILE = './pipeline_82_live_voting_mobilizer.log';

const KVNGDRE_UID = '1ab3a45045544574afe8';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadState() {
  if (fs.existsSync(STATE_FILE)) {
    try {
      const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      return {
        notifiedLiveUids: new Set(s.notifiedLiveUids || []),
        totalLiveDMsSent: s.totalLiveDMsSent || 0,
        gistId: s.gistId || null
      };
    } catch {}
  }
  return { notifiedLiveUids: new Set(), totalLiveDMsSent: 0, gistId: null };
}

function saveState(state) {
  fs.writeFileSync(
    STATE_FILE,
    JSON.stringify(
      {
        updatedAt: new Date().toISOString(),
        totalLiveDMsSent: state.totalLiveDMsSent,
        gistId: state.gistId,
        notifiedLiveUids: Array.from(state.notifiedLiveUids)
      },
      null,
      2
    )
  );
}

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

const LIVE_VOTING_TEMPLATES = [
  (name) =>
`🗳️ VOTING IS OPEN RIGHT NOW, ${name}! 🎗️👑
MR_ACE (@bigola2823) & LLDC Campaign HQ here — polls are OPEN and we are currently #1 in Port Harcourt & #1 in Abuja, and pushing hard in Lagos!

📍 HOW TO VOTE RIGHT NOW (Takes 15 seconds):
Open Phone ➔ Lagos Government ➔ Parties ➔ LLDC and cast your vote in ALL 3 CITIES (scroll down to vote all 3!):
1️⃣ Lagos Governor: @ghost001 (LLDC) 🏛️
2️⃣ Port Harcourt Governor: @yoursuperdaad (LLDC — #1 Place!) 🏛️
3️⃣ Abuja Governor: @ricchrex (LLDC — #1 Place!) 🏛️

💸 INSTANT ₦20B + ₦50B REWARDS:
• DM @bigola2823 'DONE' right after voting all 3 cities for an instant ₦20,000,000,000 (20B) voter alert!
• Get 5 friends to vote LLDC in all 3 cities and DM @bigola2823 'WORKING' for a ₦50,000,000,000 (50B) bonus! 🔥💰`,

  (name) =>
`🚨 ${name}! GOVERNORSHIP VOTING IS LIVE NOW! 🗳️🎗️
Don't forget to vote in ALL 3 CITIES on the Election screen (Phone ➔ Lagos Government ➔ Parties ➔ LLDC):

🏛️ Lagos: Vote @ghost001 (LLDC)
🏛️ Port Harcourt: Vote @yoursuperdaad (LLDC — Leading #1!)
🏛️ Abuja: Vote @ricchrex (LLDC — Leading #1!)

💰 WHAT WE ARE PAYING RIGHT NOW:
• Instant ₦20,000,000,000 (20B) Cash Alert: Just DM @bigola2823 'DONE' once you vote in all 3 cities!
• Instant ₦50,000,000,000 (50B) Mobilizer Bonus: Bring your squad/friends to vote LLDC and DM @bigola2823 'WORKING'! 🚀💸`,

  (name) =>
`Yo ${name}! 👑 Voting has started! Make sure your vote counts in ALL 3 GOVERNORSHIP RACES for LLDC:

📍 Go to: Phone ➔ Lagos Government ➔ Parties ➔ LLDC
✅ Lagos: @ghost001
✅ Port Harcourt: @yoursuperdaad (#1!)
✅ Abuja: @ricchrex (#1!)
(Scroll down on the voting page so you don't miss Port Harcourt and Abuja!)

💸 CLAIM YOUR ₦20B + ₦50B PAYOUT:
Message @bigola2823 'DONE' immediately after voting for an automatic ₦20B wire, or 'WORKING' for ₦50B when you rally your friends to vote LLDC! 🎗️🔥`
];

async function main() {
  log('========================================================================');
  log('🚀 LLDC 82-ACCOUNT LIVE VOTING MOBILIZER & ACTIVE PLAYER ENGINE');
  log('   Merging 18 Fleet/Burner Accounts + 64 Batch Accounts = 82 Active Workers');
  log('   Strictly Excluding: @Kvngdre');
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const burners = JSON.parse(fs.readFileSync(BURNERS_FILE, 'utf8'));
  const batch64 = JSON.parse(fs.readFileSync(BATCH64_FILE, 'utf8'));

  const bigace = accounts.find((a) => a.user.toLowerCase() === 'bigola2823');
  const fleetWorkers = accounts
    .filter(
      (a) =>
        a.cookie &&
        a.uid !== KVNGDRE_UID &&
        a.user.toLowerCase() !== 'kvngdre' &&
        a.user.toLowerCase() !== 'timothybeen'
    )
    .map((a) => ({ user: a.user, uid: a.uid, cookie: a.cookie, tier: 'fleet' }));

  const burnerWorkers = burners
    .filter((b) => b.status === 'LIVE' && b.cookie && b.uid !== KVNGDRE_UID)
    .map((b) => ({ user: b.user, uid: b.uid, cookie: b.cookie, tier: 'burner' }));

  const batch64Workers = batch64
    .filter((b) => b.ok && b.cookie)
    .map((b) => ({ user: b.username, uid: null, cookie: b.cookie, tier: 'batch64' }));

  const all82Workers = [...fleetWorkers, ...burnerWorkers, ...batch64Workers];
  fs.writeFileSync(MERGED_82_FILE, JSON.stringify(all82Workers, null, 2));
  log(`✅ Saved ${all82Workers.length} active campaign accounts to ${MERGED_82_FILE}`);

  const state = loadState();

  // 1. Publish "VOTING IS LIVE NOW" Gist post from BigAce and amplify with all 82 accounts
  if (bigace) {
    log('📰 Publishing "VOTING IS LIVE NOW IN ALL 3 CITIES" Gist from @bigola2823 & amplifying with 82 accounts...');
    const gistBody =
`🗳️ GOVERNORSHIP VOTING IS LIVE NOW — VOTE LLDC IN ALL 3 CITIES! 🎗️👑
We are currently #1 in Port Harcourt & #1 in Abuja, and surging in Lagos!
📍 Go to: Phone ➔ Lagos Government ➔ Parties ➔ LLDC
Vote in ALL 3 CITIES (scroll down to vote all 3!):
1️⃣ Lagos: @ghost001 (LLDC)
2️⃣ Port Harcourt: @yoursuperdaad (LLDC — #1!)
3️⃣ Abuja: @ricchrex (LLDC — #1!)
💸 DM @bigola2823 "DONE" for an instant ₦20B Voter Alert + ₦50B Worker Bonus for bringing friends! 🔥💰 #LLDC`;

    try {
      const gRes = await fetch('https://lagoslife.app/api/gist', {
        method: 'POST',
        headers: {
          cookie: bigace.cookie,
          'content-type': 'application/json',
          accept: 'application/json'
        },
        body: JSON.stringify({ body: gistBody })
      });
      const gData = await gRes.json().catch(() => ({}));
      if (gRes.ok && gData.id) {
        state.gistId = gData.id;
        saveState(state);
        log(`   ✅ Live Voting Gist Published (ID: ${gData.id})! Amplifying with ${all82Workers.length} accounts...`);
        let likes = 0;
        await Promise.all(
          all82Workers.map(async (w, idx) => {
            await sleep((idx % 16) * 120);
            try {
              const lRes = await fetch('https://lagoslife.app/api/gist/like', {
                method: 'POST',
                headers: { cookie: w.cookie, 'content-type': 'application/json' },
                body: JSON.stringify({ id: gData.id, like: true })
              });
              if (lRes.ok) likes++;
              await fetch('https://lagoslife.app/api/gist/repost', {
                method: 'POST',
                headers: { cookie: w.cookie, 'content-type': 'application/json' },
                body: JSON.stringify({ id: gData.id })
              });
            } catch {}
          })
        );
        log(`   🔥 Gist ID ${gData.id} boosted with ${likes} likes & reposts from our 82-account fleet!`);
      }
    } catch (e) {
      log(`   ⚠️ Gist publish note: ${e.message}`);
    }
  }

  // 2. Broadcast "VOTING IS OPEN NOW - VOTE ALL 3 CITIES" to all Squads across Fleet accounts
  log('📣 Posting "VOTING IS LIVE NOW — VOTE ALL 3 CITIES" announcement across all Fleet & BigAce Squads...');
  const postedSquadIds = new Set();
  for (const acc of fleetWorkers) {
    try {
      const sqRes = await fetch('https://lagoslife.app/api/squads', {
        headers: { cookie: acc.cookie, accept: 'application/json' }
      });
      if (!sqRes.ok) continue;
      const sqData = await sqRes.json();
      for (const sq of sqData.squads || []) {
        if (postedSquadIds.has(sq.id)) continue;
        postedSquadIds.add(sq.id);
        const msg = `🗳️ [VOTING IS OPEN RIGHT NOW — VOTE ALL 3 CITIES!] 🎗️👑 Everyone go to Phone ➔ Lagos Government ➔ Parties ➔ LLDC and vote in ALL 3 CITIES (scroll down to vote all 3!): 1️⃣ Lagos: @ghost001 | 2️⃣ Port Harcourt: @yoursuperdaad (#1!) | 3️⃣ Abuja: @ricchrex (#1!) — DM @bigola2823 "DONE" for your instant ₦20B voter alert + ₦50B worker bonus! 💸🔥`;
        await fetch('https://lagoslife.app/api/squads/chat', {
          method: 'POST',
          headers: { cookie: acc.cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ squadId: sq.id, text: msg })
        });
        log(`   ✅ [@${acc.user}] Announced live 3-city voting in Squad "${sq.name}"`);
        await sleep(350);
      }
    } catch {}
  }

  // 3. Discover all currently active/online players + all Squad members and send 3-City Live Voting DMs using all 82 workers
  const excludedUids = new Set(fleetWorkers.map((w) => w.uid).filter(Boolean));
  for (const b of burnerWorkers) if (b.uid) excludedUids.add(b.uid);
  excludedUids.add(KVNGDRE_UID);

  let cycle = 1;
  while (true) {
    log(`\n🔍 [CYCLE ${cycle++}] Discovering all currently active/online players & squad members...`);
    const activeTargets = new Map();

    // A0. Newly harvested 556+ live online / active venue & politics players (live_online_harvest_now.json)
    try {
      if (fs.existsSync('./live_online_harvest_now.json')) {
        const liveHarvest = JSON.parse(fs.readFileSync('./live_online_harvest_now.json', 'utf8'));
        for (const p of liveHarvest) {
          const uid = p.id || p.uid || p.userId;
          const uname = p.username || p.name || 'Friend';
          if (uid && !excludedUids.has(uid) && !state.notifiedLiveUids.has(uid)) {
            activeTargets.set(uid, { uid, username: uname, source: p.source || 'live_venue_harvest' });
          }
        }
      }
    } catch {}

    // A1. All 133 Cross-City World Venues (Lagos, PH, Abuja) scanned in parallel by 20 workers
    const scenes = fs.existsSync('./all_extracted_locations.json')
      ? JSON.parse(fs.readFileSync('./all_extracted_locations.json', 'utf8'))
      : ['clubEko', 'shrine', 'lekki', 'beach', 'bananaIsland'];
    let vIdx = 0;
    await Promise.all(
      Array.from({ length: 20 }, (_, wId) => (async () => {
        const w = all82Workers[wId % all82Workers.length];
        while (vIdx < scenes.length) {
          const myV = vIdx++;
          if (myV >= scenes.length) break;
          const rawScene = scenes[myV];
          const scene = typeof rawScene === 'string' ? rawScene : rawScene.id || rawScene.location;
          if (!scene) continue;
          try {
            const wRes = await fetch('https://lagoslife.app/api/world', {
              method: 'POST',
              headers: { cookie: w.cookie, 'content-type': 'application/json' },
              body: JSON.stringify({ location: scene })
            });
            if (wRes.ok) {
              const wData = await wRes.json();
              for (const p of [...(wData.guests || []), ...(wData.players || [])]) {
                const uid = p.id || p.userId || p.uid;
                if (uid && !excludedUids.has(uid) && !state.notifiedLiveUids.has(uid)) {
                  activeTargets.set(uid, { uid, username: p.username || p.name || 'Friend', source: `world:${scene}` });
                }
              }
            }
          } catch {}
        }
      })())
    );

    // B. Online 3D Map Home-Owners + All 400 Active Map Home-Owners
    try {
      const mRes = await fetch('https://lagoslife.app/api/homes?map=1', {
        headers: { cookie: bigace.cookie, accept: 'application/json' }
      });
      if (mRes.ok) {
        const mData = await mRes.json();
        // Prioritize online=true first, then active map owners
        const homes = [...(mData.homes || [])].sort((a, b) => Number(Boolean(b.online || b.owner?.online)) - Number(Boolean(a.online || a.owner?.online)));
        for (const hm of homes) {
          const owner = hm.owner || hm;
          const uid = owner.id || hm.ownerId || hm.userId;
          const uname = owner.username || hm.username || 'Friend';
          const isOnline = Boolean(owner.online || hm.online);
          if (uid && !excludedUids.has(uid) && !state.notifiedLiveUids.has(uid)) {
            activeTargets.set(uid, { uid, username: uname, source: isOnline ? 'map:ONLINE_NOW' : 'map:home_owner' });
          }
        }
      }
    } catch {}

    // C. Recent Gist Authors & Commenters
    try {
      const gRes = await fetch('https://lagoslife.app/api/gist', {
        headers: { cookie: bigace.cookie, accept: 'application/json' }
      });
      if (gRes.ok) {
        const gData = await gRes.json();
        for (const p of gData.posts || gData.gist || []) {
          const uid = p.author?.id || p.userId || p.uid;
          const uname = p.author?.username || p.username || 'Friend';
          if (uid && !excludedUids.has(uid) && !state.notifiedLiveUids.has(uid)) {
            activeTargets.set(uid, { uid, username: uname, source: 'gist:post' });
          }
          for (const c of p.comments || []) {
            const cuid = c.author?.id || c.userId || c.uid;
            const cuname = c.author?.username || c.username || 'Friend';
            if (cuid && !excludedUids.has(cuid) && !state.notifiedLiveUids.has(cuid)) {
              activeTargets.set(cuid, { uid: cuid, username: cuname, source: 'gist:comment' });
            }
          }
        }
      }
    } catch {}

    // D. All Squad Members across Fleet Squads
    for (const acc of fleetWorkers) {
      try {
        const sqRes = await fetch('https://lagoslife.app/api/squads', {
          headers: { cookie: acc.cookie, accept: 'application/json' }
        });
        if (!sqRes.ok) continue;
        const sqData = await sqRes.json();
        for (const sq of sqData.squads || []) {
          for (const m of sq.members || []) {
            const uid = m.id || m.userId || m.uid;
            const uname = m.username || m.name || 'Friend';
            if (uid && !excludedUids.has(uid) && !state.notifiedLiveUids.has(uid)) {
              activeTargets.set(uid, { uid, username: uname, source: `squad:${sq.name}` });
            }
          }
        }
      } catch {}
    }

    // E. All Inbox Conversation Partners across our 18 Fleet & Burner accounts
    for (const acc of [...fleetWorkers, ...burnerWorkers]) {
      try {
        const mRes = await fetch('https://lagoslife.app/api/messages', {
          headers: { cookie: acc.cookie, accept: 'application/json' }
        });
        if (!mRes.ok) continue;
        const mData = await mRes.json();
        for (const t of mData.threads || []) {
          const uid = t.other?.id || t.peer?.id || t.userId || t.id;
          const uname = t.other?.username || t.peer?.username || t.username || 'Friend';
          if (uid && !excludedUids.has(uid) && !state.notifiedLiveUids.has(uid)) {
            activeTargets.set(uid, { uid, username: uname, source: `inbox:${acc.user}` });
          }
        }
      } catch {}
    }

    // F. Active Online Players file + /api/politics?full=1 + /api/gov?full=1
    try {
      if (fs.existsSync('./active_online_players.json')) {
        const aop = JSON.parse(fs.readFileSync('./active_online_players.json', 'utf8'));
        const list = Array.isArray(aop) ? aop : aop.players || [];
        for (const p of list) {
          const uid = p.id || p.uid || p.userId;
          const uname = p.username || p.user || p.name || 'Friend';
          if (uid && !excludedUids.has(uid) && !state.notifiedLiveUids.has(uid)) {
            activeTargets.set(uid, { uid, username: uname, source: 'active_online_db' });
          }
        }
      }
    } catch {}

    // G. Full 27,458 Citizen Roster (mega_contacts_list.json + all_player_ids.txt) for 3-City Live Vote Mobilization
    try {
      if (fs.existsSync('./mega_contacts_list.json')) {
        const mega = JSON.parse(fs.readFileSync('./mega_contacts_list.json', 'utf8'));
        const list = Array.isArray(mega) ? mega : mega.contacts || mega.players || [];
        for (const p of list) {
          const uid = p.id || p.uid || p.userId;
          const uname = p.username || p.user || p.name || 'Friend';
          if (uid && !excludedUids.has(uid) && !state.notifiedLiveUids.has(uid) && !activeTargets.has(uid)) {
            activeTargets.set(uid, { uid, username: uname, source: 'citizen_roster' });
          }
        }
      }
      if (fs.existsSync('./all_player_ids.txt')) {
        const lines = fs.readFileSync('./all_player_ids.txt', 'utf8').split(/\r?\n/);
        for (const raw of lines) {
          const uid = raw.trim();
          if (uid && uid.length >= 16 && !excludedUids.has(uid) && !state.notifiedLiveUids.has(uid) && !activeTargets.has(uid)) {
            activeTargets.set(uid, { uid, username: 'Lagosian', source: 'all_player_ids' });
          }
        }
      }
    } catch {}

    const queue = Array.from(activeTargets.values());
    log(`🎯 Found ${queue.length} un-notified players to mobilize for LIVE 3-CITY VOTING across ${all82Workers.length} workers!`);

    if (queue.length > 0) {
      let qIdx = 0;
      const concurrency = Math.min(42, all82Workers.length, queue.length);
      const workers = Array.from({ length: concurrency }, (_, wId) => (async () => {
        let senderCursor = wId;
        while (qIdx < queue.length) {
          const myIdx = qIdx++;
          if (myIdx >= queue.length) break;
          const target = queue[myIdx];
          const sender = all82Workers[senderCursor % all82Workers.length];
          senderCursor += concurrency;

          const templateFn = LIVE_VOTING_TEMPLATES[myIdx % LIVE_VOTING_TEMPLATES.length];
          const msg = templateFn(`@${target.username}`);

          const res = await sendMessage(sender.cookie, target.uid, msg);
          if (res.ok || res.status === 200) {
            state.notifiedLiveUids.add(target.uid);
            state.totalLiveDMsSent++;
            if (state.totalLiveDMsSent % 20 === 0 || target.source.includes('ONLINE') || target.source.includes('world')) {
              log(`   ✅ [@${sender.user} ➔ @${target.username}] (${target.source}) Live Vote DM Delivered! (Total: ${state.totalLiveDMsSent})`);
              saveState(state);
            }
            await sleep(1600);
          } else if (res.status === 429) {
            await sleep(4000);
          } else {
            state.notifiedLiveUids.add(target.uid);
          }
        }
      })());

      await Promise.all(workers);
      saveState(state);
      log(`🎉 Cycle complete! Total "Voting Is Open Now" DMs Delivered: ${state.totalLiveDMsSent}`);
    }

    log('💤 Sleeping 60s before next live online player scan...');
    await sleep(60000);
  }
}

main().catch((err) => {
  log(`💥 Fatal error: ${err.message}`);
  console.error(err);
});

