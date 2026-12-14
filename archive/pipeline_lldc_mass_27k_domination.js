import fs from 'node:fs';
import crypto from 'node:crypto';

const ACCOUNTS_FILE = './data/accounts.json';
const BURNERS_FILE = './data/campaign_burners.json';
const ALL_PLAYER_IDS_FILE = './all_player_ids.txt';
const DISCOVERED_PLAYERS_FILE = './all_discovered_players.json';
const STATE_FILE = './balances_lldc_mass_27k_domination.json';
const LOG_FILE = './pipeline_lldc_mass_27k_domination.log';

const DM_DELAY_MS = 1600; // ~1.6s per worker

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
      startedAt: new Date().toISOString(),
      sentIds: {},
      paidOutIds: {},
      totalDmsSent: 0,
      totalBountiesPaid: 0,
      totalCashPaid: 0,
      completed: false
    };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function getPartyStats(cookie) {
  try {
    const res = await fetch('https://lagoslife.app/api/parties?full=1', {
      headers: { cookie, accept: 'application/json' }
    });
    if (res.ok) {
      const data = await res.json();
      const parties = data.parties || [];
      const lldc = parties.find(p => p.acronym === 'LLDC' || p.id === 'b80b966fbd6d4e81a6e1');
      const nip = parties.find(p => p.acronym === 'NIP');
      const omr = parties.find(p => p.acronym === 'OMR');
      return {
        lldc: lldc ? lldc.members : '?',
        nip: nip ? nip.members : '?',
        omr: omr ? omr.members : '?'
      };
    }
  } catch {}
  return null;
}

async function sendCashPayout(sender, toUid, amount, note) {
  const idempotencyKey = crypto.randomUUID();
  const body = {
    to: toUid,
    amount: amount,
    note: note || 'LLDC Automated Voter Credit 🏛️⚡'
  };
  if (sender.pin) body.pin = sender.pin;

  try {
    const res = await fetch('https://lagoslife.app/api/send', {
      method: 'POST',
      headers: {
        cookie: sender.cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'idempotency-key': idempotencyKey,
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

async function sendMessage(cookie, toUid, text) {
  try {
    const res = await fetch('https://lagoslife.app/api/messages', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({
        to: toUid,
        body: text
      })
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  } catch (e) {
    return { status: 0, ok: false, error: e.message };
  }
}

// 5 Dynamic Message Templates
const MESSAGE_TEMPLATES = [
  (name) => 
`Hey ${name}! 🚨 URGENT NOTICE FROM LLDC: 🗳️
Voting commences by 8:00 PM! Make sure you join the party first and vote for LLDC! 🏛️

📍 STEP 1 — JOIN LLDC BEFORE 8:00 PM:
Phone ➔ Lagos Government ➔ Parties ➔ LLDC (Join LL Democratic Congress before voting commences by 8:00 PM!)

🗳️ STEP 2 — VOTE FOR LLDC AT 8:00 PM:
• Lagos State: @ghost001 (LLDC) 🏛️
• Port Harcourt (PH): @yoursuperdaad (LLDC) 🏛️
• Abuja: @ricchrex (LLDC) 🏛️

💸 AUTOMATED VOTER ALLOCATION + WORKER BONUS:
Reply 'DONE' once you join LLDC and our system will credit your wallet automatically! Bring your friends to join & vote LLDC for massive bonus payouts! ⚡🔥`,

  (name) =>
`Greetings ${name}! 🏛️ IMPORTANT ELECTION UPDATE:
Voting commences by 8:00 PM! Join LLDC first before 8:00 PM and vote for LLDC when polls open! ✊🔥

📍 HOW TO JOIN & VOTE LLDC:
1. Phone ➔ Lagos Government ➔ Parties ➔ LLDC (Join before voting commences by 8:00 PM!)
2. Vote for LLDC Governorship Candidates at 8:00 PM:
   • Lagos: @ghost001 | • PH: @yoursuperdaad | • Abuja: @ricchrex

💰 AUTOMATIC CITIZEN CREDITS:
Our payout system credits verified members automatically after joining. Reply 'DONE' to get credited and invite your friends to earn extra worker bounties! 💸✨`,

  (name) =>
`Hello ${name}! ⏰ VOTING COMMENCES BY 8:00 PM!
Don't let botnets take over. Join LLDC first before 8:00 PM and vote for LLDC! 🏛️🗳️

📍 QUICK INSTRUCTIONS:
1. Go to Phone ➔ Lagos Government ➔ Parties ➔ LLDC (Join the party first before 8:00 PM!)
2. Vote for LLDC when voting commences by 8:00 PM:
   🏛️ Lagos: @ghost001 | 🏛️ Port Harcourt: @yoursuperdaad | 🏛️ Abuja: @ricchrex

⚡ AUTOMATED AIRDROP QUEUE:
We are crediting all real players automatically after joining (reply 'DONE'), plus paying huge bonuses to everyone getting their friends to join & vote LLDC! 💸👑`,

  (name) =>
`Hey ${name}! 🚨 LLDC CAMPAIGN ALERT:
Voting commences by 8:00 PM! Join the party first and vote for LLDC! 🏛️💪

📍 HOW TO LOCK IN BEFORE 8:00 PM:
• Open Phone ➔ Lagos Government ➔ Parties ➔ LLDC (Join before 8:00 PM!)
• Vote for LLDC Governorship Champions: @ghost001 (Lagos), @yoursuperdaad (PH), and @ricchrex (Abuja)!

💸 AUTOMATED CASH CREDITING:
Reply 'DONE' once you've joined LLDC and our automated system will process your credit directly! Get your friends to join & vote LLDC too for bonus payouts! 🚀💸`,

  (name) =>
`URGENT: ${name}, voting commences by 8:00 PM! 🗳️⚡
The real citizens are mobilizing behind LL Democratic Congress (LLDC) 🎗️. Join the party first before 8:00 PM and vote for LLDC! 🏛️

📍 JOIN IN 10 SECONDS (BEFORE 8:00 PM):
Phone ➔ Lagos Government ➔ Parties ➔ LLDC!
Then vote for our official LLDC Candidates at 8:00 PM:
• Lagos Governor: @ghost001
• Port Harcourt Governor: @yoursuperdaad
• Abuja Governor: @ricchrex

💰 AUTOMATED PAYOUT NOTICE:
Reply 'DONE' after joining LLDC for your instant automated voter payout, and tell your friends to join & vote LLDC! 💸🔥`
];

// Load full 27k citizen database
function loadFull27kCitizens(fleetUids) {
  log('📡 Loading complete 27,000+ citizen database & contacts...');

  const usernameMap = new Map();
  const priorityIds = new Set();

  if (fs.existsSync('./mega_contacts_list.json')) {
    try {
      const mega = JSON.parse(fs.readFileSync('./mega_contacts_list.json', 'utf8'));
      for (const p of mega) {
        if (p.id) {
          const clean = p.id.toLowerCase();
          const uname = (p.username || p.name || '').replace(/^@/, '');
          if (uname) usernameMap.set(clean, uname);
        }
      }
      log(`   Loaded ${usernameMap.size} contacts from mega_contacts_list.json!`);
    } catch {}
  }

  if (fs.existsSync(DISCOVERED_PLAYERS_FILE)) {
    try {
      const discovered = JSON.parse(fs.readFileSync(DISCOVERED_PLAYERS_FILE, 'utf8'));
      for (const p of discovered) {
        if (p.id) {
          const clean = p.id.toLowerCase();
          const uname = (p.username || p.name || '').replace(/^@/, '');
          if (uname) usernameMap.set(clean, uname);
        }
      }
    } catch {}
  }

  if (fs.existsSync('./active_online_players.json')) {
    try {
      const active = JSON.parse(fs.readFileSync('./active_online_players.json', 'utf8'));
      for (const p of active) {
        const clean = (p.id || p.uid || '').toLowerCase();
        if (clean) {
          priorityIds.add(clean);
          const uname = (p.username || p.name || '').replace(/^@/, '');
          if (uname) usernameMap.set(clean, uname);
        }
      }
    } catch {}
  }

  const rawIds = fs.readFileSync(ALL_PLAYER_IDS_FILE, 'utf8')
    .split(/\r?\n/)
    .map(s => s.trim().toLowerCase())
    .filter(s => /^[0-9a-f]{20}$/.test(s));

  const uniqueIds = Array.from(new Set([...priorityIds, ...rawIds]));
  log(`   Found ${uniqueIds.length} valid 20-hex player IDs across all contact databases!`);

  const citizens = [];
  for (const id of uniqueIds) {
    if (fleetUids.has(id)) continue;
    const knownUsername = usernameMap.get(id);
    citizens.push({
      id,
      username: knownUsername || '',
      name: knownUsername ? `@${knownUsername}` : 'Citizen'
    });
  }

  return citizens;
}

// Background Auto-Payout Listener: checks all inboxes every 3s and pays automated credit on claim!
async function startAutoPayoutDaemon(senders, state, treasurySender) {
  log(`🤖 Auto-Payout Daemon ONLINE! Funding Treasury: @${treasurySender.user}`);
  const BOUNTY_AMOUNT = 5_000_000_000; // ₦5 Billion automatic credit per claim

  async function checkInboxes() {
    for (const sender of senders) {
      try {
        const res = await fetch('https://lagoslife.app/api/messages', {
          headers: { cookie: sender.cookie, accept: 'application/json' }
        });
        if (!res.ok) continue;
        const data = await res.json();
        const threads = data.threads || [];

        for (const t of threads) {
          const userId = t.id || t.with || t.userId;
          if (!userId || state.paidOutIds[userId]) continue;

          const lastMsg = (t.lastMessage || t.body || t.text || '').toLowerCase();
          const isClaim = /done|switch|joined|join|lldc|voted|vote|paid|sent|claimed|here|yes|switched/i.test(lastMsg);

          if (isClaim) {
            log(`🎯 [AUTOMATED CLAIM DETECTED] Citizen @${t.username || userId} messaged: "${lastMsg}"!`);
            log(`   💸 Dispatching ₦5,000,000,000 (5B) Automated Credit from @${treasurySender.user}...`);

            const payRes = await sendCashPayout(treasurySender, userId, BOUNTY_AMOUNT, 'LLDC Automated Voter Credit 🏛️⚡');
            if (payRes.ok || payRes.status === 200) {
              state.paidOutIds[userId] = {
                at: new Date().toISOString(),
                username: t.username,
                amount: BOUNTY_AMOUNT
              };
              state.totalBountiesPaid += 1;
              state.totalCashPaid += BOUNTY_AMOUNT;
              saveState(state);

              log(`   🎉 ₦5B CREDITED to @${t.username || userId}! (Total Payouts: ${state.totalBountiesPaid})`);

              // Send confirmation DM
              const confText = 
`🎉 AUTOMATIC CREDIT PROCESSED! ₦5,000,000,000 (5B) has been credited to your balance! 💸
Thank you for standing with LL Democratic Congress (LLDC) 🎗️!
Polls open in 1 hour at the Polling Unit on Lagos Island — see you at the ballot! 🔥`;

              await sendMessage(sender.cookie, userId, confText);
            } else {
              log(`   ⚠️ Automated payout response (${payRes.status}): ${JSON.stringify(payRes.data)}`);
            }
          }
        }
      } catch {}
      await sleep(250);
    }
  }

  (async () => {
    while (!state.completed) {
      await checkInboxes();
      await sleep(3500);
    }
  })();
}

async function main() {
  log('========================================================================');
  log('🏛️ LLDC MASS 27,000 CITIZEN OUTREACH & AUTOMATED VOTER ENGINE');
  log('   Rule: STRICTLY EXCLUDE @kvngdre FROM SENDING MESSAGES (@milespete INCLUDED!)');
  log('   Fleet: 10 Burners + 8 Fleet Accounts (MilesPete, PrinceDavid, Danyeko, Kuronox, Reze, etc.)');
  log('   Mission: Mobilize all 27,000 real players before polls open at 8:00 PM!');
  log('========================================================================');

  const accountsRaw = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const burnersRaw = JSON.parse(fs.readFileSync(BURNERS_FILE, 'utf8'));

  const senders = [];

  // 1. All 10 Campaign Burners
  for (const b of burnersRaw) {
    if (b.status === 'LIVE' && b.cookie) {
      senders.push({
        name: b.name || b.user,
        user: b.user,
        uid: b.uid,
        cookie: b.cookie
      });
    }
  }

  // 2. Approved Fleet Accounts (INCLUDES milespete; STRICTLY NO kvngdre; bigola2823 runs its own dedicated BigAce network pipeline)
  const allowedFleet = ['milespete', 'princedavid', 'danyeko', 'kuronox', 'rezeeeee', 'mr_who', 'blaqdiamond', 'blaqsebastian'];
  for (const acc of accountsRaw) {
    const userLow = acc.user.toLowerCase();
    // HARD ENFORCEMENT: NEVER ALLOW kvngdre
    if (userLow === 'kvngdre') {
      log(`🛡️ [PROTECTED ACCOUNT] Excluding @${acc.user} from sending messages as instructed.`);
      continue;
    }
    if (allowedFleet.includes(userLow) && acc.cookie) {
      senders.push({
        name: acc.name,
        user: acc.user,
        uid: acc.uid,
        cookie: acc.cookie,
        pin: acc.pin
      });
    }
  }

  // Verify protection
  const dreCheck = senders.find(s => s.user.toLowerCase() === 'kvngdre');
  if (dreCheck) {
    throw new Error('FATAL: Protected account @kvngdre detected in senders list!');
  }

  // Treasury funding account for automated claim payouts: @danyeko or @princedavid
  const treasurySender = senders.find(s => s.user.toLowerCase() === 'danyeko') ||
                         senders.find(s => s.user.toLowerCase() === 'princedavid') ||
                         senders[0];

  log(`👥 Parallel Sending Fleet Armed: ${senders.length} accounts!`);
  for (const s of senders) {
    log(`   • @${s.user} (${s.name})`);
  }
  log(`💳 Automated Payout Treasury Account: @${treasurySender.user}`);

  const initialStats = await getPartyStats(senders[0].cookie);
  if (initialStats) {
    log(`📊 CURRENT PARTY STANDINGS: LLDC: ${initialStats.lldc} | NIP: ${initialStats.nip} | OMR: ${initialStats.omr}`);
  }

  const fleetUids = new Set(senders.map(s => s.uid).filter(Boolean));
  // Add miles and dre uids to exclusion set so they don't get messaged
  fleetUids.add('bc745837935d45efbf47'); // milespete
  fleetUids.add('1ab3a45045544574afe8'); // kvngdre

  const citizens = loadFull27kCitizens(fleetUids);
  log(`🎯 Total Eligible Citizens in Outreach Queue: ${citizens.length} CITIZENS!`);

  const state = loadState();
  log(`📈 Resuming State: ${state.totalDmsSent} DMs previously sent.`);

  // Start background auto-payout daemon
  await startAutoPayoutDaemon(senders, state, treasurySender);

  let queueIdx = 0;

  async function runWorker(sender, workerIdx) {
    log(`👷 Worker #${workerIdx + 1} [@${sender.user}] Online...`);

    while (queueIdx < citizens.length) {
      const citizen = citizens[queueIdx++];
      if (!citizen) break;

      if (state.sentIds[citizen.id]) continue;

      const templateFn = MESSAGE_TEMPLATES[queueIdx % MESSAGE_TEMPLATES.length];
      const messageText = templateFn(citizen.name);
      const handle = citizen.username ? `@${citizen.username}` : citizen.id.slice(0, 8);

      let sent = false;
      let attempts = 0;

      while (!sent && attempts < 3) {
        attempts++;
        const res = await sendMessage(sender.cookie, citizen.id, messageText);

        if (res.ok || res.status === 200) {
          sent = true;
          state.sentIds[citizen.id] = {
            at: new Date().toISOString(),
            sender: sender.user,
            username: citizen.username
          };
          state.totalDmsSent += 1;
          saveState(state);

          log(`✅ [@${sender.user} ➔ ${handle}] Delivered! (Total DMs: ${state.totalDmsSent}/${citizens.length})`);
          await sleep(DM_DELAY_MS);
        } else if (res.status === 429) {
          log(`⏳ [@${sender.user}] Rate limited (429). Resting 7s...`);
          await sleep(7000);
        } else {
          const errMsg = res.data?.error || res.error || JSON.stringify(res.data);
          state.sentIds[citizen.id] = { at: new Date().toISOString(), status: 'error', error: errMsg };
          saveState(state);
          await sleep(1000);
          break;
        }
      }

      if (state.totalDmsSent % 50 === 0) {
        const stats = await getPartyStats(sender.cookie);
        if (stats) {
          log(`📊 LIVE UPDATE: LLDC: ${stats.lldc} | NIP: ${stats.nip} | OMR: ${stats.omr} (DMs: ${state.totalDmsSent} | Auto-Credits: ${state.totalBountiesPaid})`);
        }
      }
    }

    log(`🏁 [@${sender.user}] Finished its queue partition!`);
  }

  log(`\n🔥 LAUNCHING ALL ${senders.length} WORKERS IN PARALLEL (STAGGERED 700ms)...`);
  const workerPromises = senders.map(async (sender, i) => {
    await sleep(i * 700);
    await runWorker(sender, i);
  });

  await Promise.all(workerPromises);

  state.completed = true;
  saveState(state);

  log('========================================================================');
  log('🎉 MASS 27K OUTREACH COMPLETE!');
  log(`   • Total DMs Dispatched: ${state.totalDmsSent}`);
  log(`   • Total Automated Credits: ${state.totalBountiesPaid}`);
  log('========================================================================');
}

main().catch(err => {
  log(`💥 FATAL ERROR: ${err.message}`);
  console.error(err);
});
