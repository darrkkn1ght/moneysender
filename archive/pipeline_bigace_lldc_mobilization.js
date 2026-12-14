import fs from 'node:fs';
import crypto from 'node:crypto';

const ACCOUNTS_FILE = './data/accounts.json';
const BURNERS_FILE = './data/campaign_burners.json';
const MEGA_CONTACTS_FILE = './mega_contacts_list.json';
const STATE_FILE = './balances_bigace_lldc_mobilization.json';
const LOG_FILE = './pipeline_bigace_lldc_mobilization.log';

const DM_DELAY_MS = 1500; // 1.5s between BigAce personal DMs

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
      squadsAnnounced: {},
      sentIds: {},
      paidOutIds: {},
      recruiterBonusesPaid: {},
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

async function sendCashPayout(cookie, toUid, amount, note) {
  const idempotencyKey = crypto.randomUUID();
  try {
    const res = await fetch('https://lagoslife.app/api/send', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'idempotency-key': idempotencyKey,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({
        to: toUid,
        amount: amount,
        note: note || 'MR_ACE x LLDC ₦20B Mobilization Alert! 🎗️👑'
      })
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

// 4 Dynamic Personal Templates from MR_ACE (@bigola2823)
const BIGACE_TEMPLATES = [
  (name) =>
`Yo ${name}! It's MR_ACE (@bigola2823) 👑! Voting commences by 8:00 PM — I need all my people joining LLDC first and voting for LLDC! 🎗️

📍 STEP 1 — JOIN LLDC BEFORE 8:00 PM:
Go to Phone ➔ Lagos Government ➔ Parties ➔ LLDC (Tap 'Join' before voting commences by 8:00 PM!)

🗳️ STEP 2 — VOTE FOR LLDC AT 8:00 PM:
• Lagos Governor: @ghost001 (LLDC) 🏛️
• Port Harcourt Governor: @yoursuperdaad (LLDC) 🏛️
• Abuja Governor: @ricchrex (LLDC) 🏛️

💸 STEP 3 — GET PAID (₦20B + ₦50B WORKER BONUS):
Reply 'DONE' right here once you join LLDC for an instant ₦20,000,000,000 (20B) cash alert from my personal treasury! Put in work getting your friends to join & vote LLDC and I'll drop an extra ₦50,000,000,000 (50B) bonus on you! 🔥💰`,

  (name) =>
`Hey ${name}! MR_ACE (@bigola2823) here 👑! Calling on my entire network — voting commences by 8:00 PM and we are winning this with LLDC! 🎗️

📍 JOIN THE PARTY FIRST (BEFORE 8:00 PM):
Phone ➔ Lagos Government ➔ Parties ➔ LLDC (Join LL Democratic Congress now before 8:00 PM!)

🗳️ VOTE FOR LLDC CANDIDATES AT 8:00 PM:
• Lagos: @ghost001 (LLDC)
• Port Harcourt: @yoursuperdaad (LLDC)
• Abuja: @ricchrex (LLDC)

💰 INSTANT ₦20B + ₦50B FOR MOBILIZING:
My treasury is paying ₦20,000,000,000 (20B) automatically the second you reply 'DONE'! Plus, get your friends & contacts to join and vote for LLDC and reply 'WORKING' for a ₦50,000,000,000 (50B) boss payout! 🚀💸`,

  (name) =>
`Greetings ${name}! It's MR_ACE (@bigola2823) 👑! Voting commences by 8:00 PM and I need all my real ones joining LLDC first and voting LLDC! 🎗️

📍 HOW TO JOIN LLDC BEFORE 8:00 PM:
Phone ➔ Lagos Government ➔ Parties ➔ LLDC!

🏛️ VOTE FOR LLDC WHEN POLLS OPEN AT 8:00 PM:
• Lagos: @ghost001
• Port Harcourt: @yoursuperdaad
• Abuja: @ricchrex

💸 ₦20B VOTER ALERT + ₦50B WORKER BOUNTY:
Reply 'DONE' after joining LLDC and my automated system will wire ₦20,000,000,000 (20B) straight to your wallet! Want ₦50B+? Get your people to join LLDC and vote for LLDC at 8:00 PM! 🔥👑`,

  (name) =>
`What's good ${name}! MR_ACE (@bigola2823) checking in 👑! All my people are joining LLDC before voting commences by 8:00 PM — lock in with us! 🎗️

📍 ACTION REQUIRED BEFORE 8:00 PM:
1. Open Phone ➔ Lagos Government ➔ Parties ➔ LLDC (Join the party first before 8:00 PM!)
2. Vote for LLDC when voting commences at 8:00 PM:
   • @ghost001 (Lagos) | • @yoursuperdaad (Port Harcourt) | • @ricchrex (Abuja)

💰 MASSIVE CASH PAYOUTS READY:
Reply 'DONE' here for an instant ₦20,000,000,000 (20B) credit from me! And if you put in work getting your friends to join & vote LLDC, reply 'WORKING' and I'm blessing you with ₦50,000,000,000 (50B)! Let's dominate! 🎗️💸`
];

// Broadcast to all 8 of BigAce's Squads
async function broadcastToBigAceSquads(bigace, state) {
  log('📣 Broadcasting LLDC Mobilization & Candidate Call-to-Arms across all 8 of BigAce\'s Squads...');
  try {
    const res = await fetch('https://lagoslife.app/api/squads', {
      headers: { cookie: bigace.cookie, accept: 'application/json' }
    });
    if (!res.ok) return [];
    const data = await res.json();
    const squads = data.squads || [];

    const squadMembers = [];

    for (const sq of squads) {
      if (sq.members && Array.isArray(sq.members)) {
        for (const m of sq.members) {
          squadMembers.push({ username: m, squadName: sq.name });
        }
      }

      if (state.squadsAnnounced[sq.id]) continue;

      const squadMsg =
`🚨👑 [MR_ACE OFFICIAL MOBILIZATION ORDER] 👑🚨
Everyone in "${sq.name}", listen up! Voting commences by 8:00 PM and we need 100% turnout for LLDC 🎗️!

📍 1. JOIN LLDC FIRST BEFORE 8:00 PM:
Phone ➔ Lagos Government ➔ Parties ➔ LLDC (Join LL Democratic Congress before voting commences by 8:00 PM!)

🗳️ 2. VOTE FOR LLDC AT 8:00 PM:
• Lagos State: @ghost001 (LLDC) 🏛️
• Port Harcourt (PH): @yoursuperdaad (LLDC) 🏛️
• Abuja: @ricchrex (LLDC) 🏛️

💸 3. GET TO WORK & GET PAID (₦20B + ₦50B WORKER BOUNTY):
• DM me (@bigola2823) 'DONE' for an instant ₦20,000,000,000 (20B) voter alert!
• Go recruit your friends, tell everyone to join LLDC before 8:00 PM & vote LLDC, and DM me 'WORKING' for a ₦50,000,000,000 (50B) campaign worker payout! 🔥💰`;

      try {
        const postRes = await fetch('https://lagoslife.app/api/squads', {
          method: 'POST',
          headers: {
            cookie: bigace.cookie,
            'content-type': 'application/json',
            accept: 'application/json'
          },
          body: JSON.stringify({ op: 'send', id: sq.id, body: squadMsg })
        });
        if (postRes.ok) {
          log(`   ✅ Squad Rally Posted in "${sq.name}" (${sq.members?.length || 0} members)!`);
          state.squadsAnnounced[sq.id] = new Date().toISOString();
          saveState(state);
        }
      } catch (e) {
        log(`   ⚠️ Squad post error in "${sq.name}": ${e.message}`);
      }
      await sleep(1200);
    }

    return squadMembers;
  } catch (e) {
    log(`⚠️ Error fetching BigAce squads: ${e.message}`);
    return [];
  }
}

// Publish viral Lagos Gist post from MR_ACE (@bigola2823) and amplify with fleet
async function publishBigAceGist(bigace, amplifiers) {
  log('📰 Publishing Viral Lagos Gist Call-to-Arms from MR_ACE (@bigola2823)...');
  const body =
`👑 MR_ACE (@bigola2823) OFFICIAL ELECTION CALL: JOIN LLDC & VOTE BY 8:00 PM! 🎗️💸
Voting commences by 8:00 PM! I'm calling on all my people and every real Lagosian:
1️⃣ Join LLDC first before 8:00 PM: Phone ➔ Lagos Government ➔ Parties ➔ LLDC 🎗️
2️⃣ Vote for LLDC when voting commences by 8:00 PM:
🏛️ Lagos: @ghost001 | 🏛️ PH: @yoursuperdaad | 🏛️ Abuja: @ricchrex
3️⃣ DM me 'DONE' for an instant ₦20B alert + ₦50B bonus for getting your friends to join & vote LLDC! 🔥💰 #LLDC`;

  try {
    const res = await fetch('https://lagoslife.app/api/gist', {
      method: 'POST',
      headers: {
        cookie: bigace.cookie,
        'content-type': 'application/json',
        accept: 'application/json'
      },
      body: JSON.stringify({ body })
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok && d.id) {
      log(`   ✅ MR_ACE Gist Published (ID: ${d.id})! Amplifying with ${amplifiers.length} accounts...`);
      for (const s of amplifiers) {
        try {
          await fetch('https://lagoslife.app/api/gist/like', {
            method: 'POST',
            headers: { cookie: s.cookie, 'content-type': 'application/json' },
            body: JSON.stringify({ id: d.id, like: true })
          });
          await fetch('https://lagoslife.app/api/gist/repost', {
            method: 'POST',
            headers: { cookie: s.cookie, 'content-type': 'application/json' },
            body: JSON.stringify({ id: d.id })
          });
        } catch {}
      }
      log('   🔥 MR_ACE Gist amplified across the entire armada!');
    }
  } catch (e) {
    log(`   ⚠️ Gist publish note: ${e.message}`);
  }
}

// Collect all of BigAce's people (Inbox threads + Squad members + Family/Bae network)
async function collectAllBigAcePeople(bigace, squadMembers, fleetUids) {
  log('📡 Harvesting ALL of BigAce (@bigola2823)\'s personal network & contacts...');

  // Load mega contacts lookup (username -> { id, username, name } and id -> { username, name })
  const byUsername = new Map();
  const byId = new Map();

  if (fs.existsSync(MEGA_CONTACTS_FILE)) {
    try {
      const mega = JSON.parse(fs.readFileSync(MEGA_CONTACTS_FILE, 'utf8'));
      for (const p of mega) {
        if (p.id) {
          const cleanId = p.id.toLowerCase().trim();
          const cleanUser = (p.username || '').replace(/^@/, '').trim();
          byId.set(cleanId, { id: cleanId, username: cleanUser, name: p.name || cleanUser });
          if (cleanUser) {
            byUsername.set(cleanUser.toLowerCase(), { id: cleanId, username: cleanUser, name: p.name || cleanUser });
          }
        }
      }
    } catch {}
  }

  const peopleMap = new Map(); // uid -> { id, username, name, source, priority }

  function addPerson(uid, username, name, source, priority = 1) {
    if (!uid || typeof uid !== 'string') return;
    // Extract clean 20-hex prefix if it has suffixes like 'r0' or 'w' in family.received
    const hexMatch = uid.trim().toLowerCase().match(/^([0-9a-f]{20})/);
    if (!hexMatch) return;
    const cleanId = hexMatch[1];
    if (fleetUids.has(cleanId) || cleanId === bigace.uid) return;

    const known = byId.get(cleanId);
    const finalUsername = (username || known?.username || '').replace(/^@/, '');
    const finalName = name || (finalUsername ? `@${finalUsername}` : known?.name || 'Fam');

    if (!peopleMap.has(cleanId)) {
      peopleMap.set(cleanId, {
        id: cleanId,
        username: finalUsername,
        name: finalUsername ? `@${finalUsername}` : finalName,
        source,
        priority
      });
    }
  }

  // 1. All 8 Squad Members (Priority 1 — BigAce's inner circle & LLDC squads)
  let resolvedSquadCount = 0;
  for (const sm of squadMembers) {
    const uLow = (sm.username || '').toLowerCase().replace(/^@/, '').trim();
    if (!uLow || uLow === 'bigola2823') continue;
    const match = byUsername.get(uLow);
    if (match) {
      addPerson(match.id, match.username, match.name, `squad_${sm.squadName}`, 1);
      resolvedSquadCount++;
    } else {
      // Live API lookup for any squad member not in offline cache
      try {
        const r = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(uLow)}`, {
          headers: { cookie: bigace.cookie, accept: 'application/json' }
        });
        if (r.ok) {
          const d = await r.json();
          const p = (d.players || []).find(x => (x.username || '').toLowerCase() === uLow) || d.players?.[0];
          if (p?.id) {
            addPerson(p.id, p.username, p.name, `squad_${sm.squadName}`, 1);
            resolvedSquadCount++;
          }
        }
      } catch {}
    }
  }
  log(`   • BigAce Squad Members Resolved: ${resolvedSquadCount}`);

  // 2. BigAce Direct Inbox Threads (/api/messages) (Priority 1)
  try {
    const msgRes = await fetch('https://lagoslife.app/api/messages?limit=1000', {
      headers: { cookie: bigace.cookie, accept: 'application/json' }
    });
    if (msgRes.ok) {
      const msgData = await msgRes.json();
      const threads = msgData.threads || [];
      for (const t of threads) {
        const tid = t.id || t.with || t.userId;
        addPerson(tid, t.username, t.name, 'bigace_inbox', 1);
      }
      log(`   • BigAce Inbox Threads Harvested: ${threads.length}`);
    }
  } catch {}

  // 3. BigAce Save Data: Baes + All Fleet Squad Members + Live Online World/Map/Gist Players!
  try {
    const saveRes = await fetch('https://lagoslife.app/api/save', {
      headers: { cookie: bigace.cookie, accept: 'application/json' }
    });
    if (saveRes.ok) {
      const saveData = await saveRes.json();
      const fam = saveData.game?.family || {};
      for (const baeId of Object.keys(fam.baes || {})) {
        addPerson(baeId, '', '', 'bigace_bae', 1);
      }
    }
  } catch {}

  // 4. Harvest all members of Fleet Squads (MilesPete's 17 squads, Reze's 5 squads, PrinceDavid, etc.)
  try {
    const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
    for (const acc of accounts) {
      if (['kvngdre', 'bigola2823'].includes(acc.user.toLowerCase()) || !acc.cookie) continue;
      try {
        const sRes = await fetch('https://lagoslife.app/api/squads', {
          headers: { cookie: acc.cookie, accept: 'application/json' }
        });
        if (sRes.ok) {
          const sData = await sRes.json();
          for (const sq of (sData.squads || [])) {
            for (const m of (sq.members || [])) {
              const uLow = String(m).toLowerCase().replace(/^@/, '').trim();
              const match = byUsername.get(uLow);
              if (match) {
                addPerson(match.id, match.username, match.name, `fleet_squad_${sq.name}`, 2);
              }
            }
          }
        }
      } catch {}
    }
  } catch {}

  // 5. Harvest LIVE Online Players on 3D Map (/api/homes?map=1) & World Zones (/api/world) & Gist (/api/gist)
  try {
    const hRes = await fetch('https://lagoslife.app/api/homes?map=1', {
      headers: { cookie: bigace.cookie, accept: 'application/json' }
    });
    if (hRes.ok) {
      const hData = await hRes.json();
      for (const h of (hData.homes || [])) {
        if (h.online || h.atHome) {
          addPerson(h.id || h.userId || h.uid, h.username, h.name, 'live_map_online', 2);
        }
      }
    }
  } catch {}

  const zones = ['bananaIsland', 'island', 'mainland', 'lekki', 'clubEko', 'shrine', 'beach', 'unilag', 'ekoHotels'];
  for (const loc of zones) {
    try {
      const wRes = await fetch('https://lagoslife.app/api/world', {
        method: 'POST',
        headers: { cookie: bigace.cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ location: loc })
      });
      if (wRes.ok) {
        const wData = await wRes.json();
        for (const g of [...(wData.guests || []), ...(wData.players || [])]) {
          addPerson(g.id || g.userId || g.uid, g.username, g.name, `live_world_${loc}`, 2);
        }
      }
    } catch {}
  }

  try {
    const gRes = await fetch('https://lagoslife.app/api/gist', {
      headers: { cookie: bigace.cookie, accept: 'application/json' }
    });
    if (gRes.ok) {
      const gData = await gRes.json();
      for (const post of (gData.posts || gData.gists || [])) {
        const uid = post.userId || post.authorId || post.user?.id;
        const uname = post.username || post.user?.username;
        if (uid) addPerson(uid, uname, post.name || uname, 'live_gist', 2);
      }
    }
  } catch {}

  const list = Array.from(peopleMap.values());
  list.sort((a, b) => a.priority - b.priority);
  log(`🎯 TOTAL UNIQUE PEOPLE IN BIGACE'S PERSONAL NETWORK: ${list.length}`);
  return list;
}

// Background Auto-Payout & Recruiter Bonus Daemon on BigAce's Account
async function startBigAcePayoutDaemon(bigace, state) {
  log(`🤖 BigAce Auto-Payout Daemon ONLINE! Treasury: @${bigace.user} (₦20B Voter Alert / ₦50B Recruiter Bonus)`);
  const VOTER_BOUNTY = 20_000_000_000;     // ₦20 Billion
  const RECRUITER_BOUNTY = 50_000_000_000; // ₦50 Billion

  async function checkBigAceInbox() {
    try {
      const res = await fetch('https://lagoslife.app/api/messages', {
        headers: { cookie: bigace.cookie, accept: 'application/json' }
      });
      if (!res.ok) return;
      const data = await res.json();
      const threads = data.threads || [];

      for (const t of threads) {
        const userId = t.id || t.with || t.userId;
        if (!userId) continue;

        const lastMsg = (t.lastMessage || t.body || t.text || '').toLowerCase();

        // Check for Recruiter / Worker claim (₦50B)
        const isRecruiter = /recruit|working|brought|invited|added|friends|squad|mobiliz/i.test(lastMsg);
        if (isRecruiter && !state.recruiterBonusesPaid[userId]) {
          log(`👑 [BIGACE RECRUITER CLAIM] @${t.username || userId} messaged: "${lastMsg}"!`);
          const payRes = await sendCashPayout(bigace.cookie, userId, RECRUITER_BOUNTY, 'MR_ACE ₦50B LLDC Recruiter Bonus! 👑🎗️');
          if (payRes.ok || payRes.status === 200) {
            state.recruiterBonusesPaid[userId] = {
              at: new Date().toISOString(),
              username: t.username,
              amount: RECRUITER_BOUNTY
            };
            state.totalBountiesPaid += 1;
            state.totalCashPaid += RECRUITER_BOUNTY;
            saveState(state);

            log(`   💰 ₦50B RECRUITER BONUS DELIVERED from @bigola2823 to @${t.username || userId}!`);
            await sendMessage(
              bigace.cookie,
              userId,
              `👑 ₦50,000,000,000 (50B) RECRUITER BONUS SENT! 💸\nRespect for putting in work for LL Democratic Congress (LLDC) 🎗️!\nMake sure everyone votes @ghost001 (Lagos), @yoursuperdaad (PH), and @ricchrex (Abuja) at 8:00 PM! Keep bringing more people! 🔥`
            );
          }
          continue;
        }

        // Check for standard Join/Switch/Vote claim (₦20B)
        const isClaim = /done|switch|joined|join|lldc|voted|vote|paid|sent|claimed|here|yes|switched|ghost|ricchrex|superdaad/i.test(lastMsg);
        if (isClaim && !state.paidOutIds[userId]) {
          log(`🎯 [BIGACE VOTER CLAIM] @${t.username || userId} messaged: "${lastMsg}"!`);
          const payRes = await sendCashPayout(bigace.cookie, userId, VOTER_BOUNTY, 'MR_ACE x LLDC ₦20B Voter Alert! 👑🎗️');
          if (payRes.ok || payRes.status === 200) {
            state.paidOutIds[userId] = {
              at: new Date().toISOString(),
              username: t.username,
              amount: VOTER_BOUNTY
            };
            state.totalBountiesPaid += 1;
            state.totalCashPaid += VOTER_BOUNTY;
            saveState(state);

            log(`   🎉 ₦20B DELIVERED from @bigola2823 to @${t.username || userId}! (Total Paid: ${state.totalBountiesPaid})`);
            await sendMessage(
              bigace.cookie,
              userId,
              `🎉 ₦20,000,000,000 (20B) CASH ALERT DELIVERED FROM MR_ACE! 👑💸\nWelcome to LL Democratic Congress (LLDC) 🎗️!\n🗳️ At 8:00 PM, cast your vote for our LLDC Governorship Candidates:\n• Lagos: @ghost001\n• Port Harcourt: @yoursuperdaad\n• Abuja: @ricchrex\n💰 Want an extra ₦50,000,000,000 (50B)? Get your friends to switch to LLDC right now and reply 'WORKING'! 🔥`
            );
          }
        }
      }
    } catch {}
  }

  (async () => {
    while (!state.completed) {
      await checkBigAceInbox();
      await sleep(3000);
    }
  })();
}

async function main() {
  log('========================================================================');
  log('👑 BIGACE (@bigola2823 / MR_ACE) PERSONAL NETWORK & LLDC MOBILIZATION');
  log('   Party: LL Democratic Congress (LLDC) 🎗️');
  log('   Official Candidates: @ghost001 (Lagos) | @yoursuperdaad (PH) | @ricchrex (Abuja)');
  log('   Incentives: ₦20B Instant Voter Alert + ₦50B Recruiter Worker Bonus');
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const burners = JSON.parse(fs.readFileSync(BURNERS_FILE, 'utf8'));

  const bigace = accounts.find(a => a.user.toLowerCase() === 'bigola2823');
  if (!bigace) {
    throw new Error('BigAce (@bigola2823) not found in data/accounts.json!');
  }

  const fleetUids = new Set([
    ...accounts.map(a => a.uid),
    ...burners.map(b => b.uid)
  ].filter(Boolean));

  const amplifiers = [
    ...burners.filter(b => b.status === 'LIVE' && b.cookie),
    ...accounts.filter(a => !['milespete', 'kvngdre'].includes(a.user.toLowerCase()) && a.cookie)
  ];

  const state = loadState();

  const initialStats = await getPartyStats(bigace.cookie);
  if (initialStats) {
    log(`📊 CURRENT STANDINGS: LLDC: ${initialStats.lldc} members | NIP: ${initialStats.nip} | OMR: ${initialStats.omr}`);
  }

  // 1. Broadcast to all 8 of BigAce's Squads & collect squad members
  const squadMembers = await broadcastToBigAceSquads(bigace, state);

  // 2. Publish & amplify MR_ACE viral Gist post
  await publishBigAceGist(bigace, amplifiers);

  // 3. Start BigAce Auto-Payout & Recruiter Bonus Daemon
  await startBigAcePayoutDaemon(bigace, state);

  // 4. Collect all of BigAce's people (Squads + Inbox + Family/Bae network)
  const people = await collectAllBigAcePeople(bigace, squadMembers, fleetUids);

  log(`\n🚀 STARTING DIRECT OUTREACH FROM @bigola2823 TO ALL ${people.length} OF HIS PEOPLE...`);

  for (let i = 0; i < people.length; i++) {
    const person = people[i];
    if (state.sentIds[person.id]) continue;

    const templateFn = BIGACE_TEMPLATES[i % BIGACE_TEMPLATES.length];
    const msgText = templateFn(person.name);
    const label = person.username ? `@${person.username}` : person.id.slice(0, 8);

    let sent = false;
    let attempts = 0;

    while (!sent && attempts < 3) {
      attempts++;
      const res = await sendMessage(bigace.cookie, person.id, msgText);

      if (res.ok || res.status === 200) {
        sent = true;
        state.sentIds[person.id] = {
          at: new Date().toISOString(),
          username: person.username,
          source: person.source
        };
        state.totalDmsSent += 1;
        saveState(state);

        log(`✅ [@bigola2823 ➔ ${label}] (${person.source}) Delivered! (${state.totalDmsSent}/${people.length})`);
        await sleep(DM_DELAY_MS);
      } else if (res.status === 429) {
        log(`⏳ [@bigola2823] Rate limit (429). Cooling down 6s...`);
        await sleep(6000);
      } else {
        const errMsg = res.data?.error || res.error || JSON.stringify(res.data);
        state.sentIds[person.id] = { at: new Date().toISOString(), status: 'error', error: errMsg };
        saveState(state);
        await sleep(1000);
        break;
      }
    }

    if (state.totalDmsSent % 25 === 0 && state.totalDmsSent > 0) {
      const stats = await getPartyStats(bigace.cookie);
      if (stats) {
        log(`📊 LIVE STANDINGS: LLDC: ${stats.lldc} | NIP: ${stats.nip} | OMR: ${stats.omr} (BigAce DMs: ${state.totalDmsSent}/${people.length} | Payouts: ${state.totalBountiesPaid})`);
      }
    }
  }

  log('========================================================================');
  log('🎉 ALL OF BIGACE\'S PERSONAL NETWORK MESSAGED! Keeping Auto-Payout Daemon Active...');
  log('========================================================================');
}

main().catch(err => {
  log(`💥 FATAL ERROR: ${err.message}`);
  console.error(err);
});
