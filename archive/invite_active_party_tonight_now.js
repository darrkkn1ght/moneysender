import fs from 'node:fs';
import path from 'node:path';

const ACCOUNTS_FILE = './data/accounts.json';
const STATE_FILE = './party_invites_active_now_state.json';
const LOG_FILE = './party_invites_active_now.log';
const SLEEP_MS = 3200; // 3.2s between invites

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
    return { invited: [], count: 0, startedAt: new Date().toISOString() };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendPartyInvite(cookie, userId) {
  try {
    const resp = await fetch('https://lagoslife.app/api/invite', {
      method: 'POST',
      headers: {
        'cookie': cookie,
        'content-type': 'application/json',
        'accept': 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ to: userId })
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    return { status: 0, ok: false, error: err.message };
  }
}

async function collectActivePlayers(accounts, milesCookie) {
  const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));
  const activeMap = new Map();

  log('📡 1. Scanning live inboxes of all fleet accounts for online users...');
  for (const acc of accounts) {
    if (!acc.cookie) continue;
    try {
      const resp = await fetch('https://lagoslife.app/api/messages', {
        headers: {
          'cookie': acc.cookie,
          'accept': 'application/json',
          'user-agent': 'Mozilla/5.0'
        }
      });
      if (resp.ok) {
        const data = await resp.json();
        for (const t of (data.threads || [])) {
          if (t.id && t.online && !fleetUids.has(t.id)) {
            activeMap.set(t.id, {
              id: t.id,
              username: t.username ? `@${t.username.replace(/^@/, '')}` : '',
              name: t.name || t.username || 'Player',
              source: `inbox_${acc.user}`
            });
          }
        }
      }
    } catch {}
  }
  log(`   • Found ${activeMap.size} online players from active inboxes.`);

  log('📡 2. Scanning Miles active squads for members...');
  try {
    const sResp = await fetch('https://lagoslife.app/api/squads', {
      headers: { 'cookie': milesCookie, 'user-agent': 'Mozilla/5.0' }
    });
    if (sResp.ok) {
      const sData = await sResp.json();
      const squads = sData.squads || [];
      log(`   • Found ${squads.length} squads on Miles.`);
      // Collect usernames from squads
      const usernamesToResolve = new Set();
      for (const sq of squads) {
        for (const m of (sq.members || [])) {
          if (m && m.toLowerCase() !== 'milespete') {
            usernamesToResolve.add(m.toLowerCase());
          }
        }
      }
      log(`   • Found ${usernamesToResolve.size} squad members.`);

      // Check if any squad members are already in our mega contacts or player list
      if (fs.existsSync('./mega_contacts_list.json')) {
        const mega = JSON.parse(fs.readFileSync('./mega_contacts_list.json', 'utf8'));
        for (const p of mega) {
          if (p.username && usernamesToResolve.has(p.username.toLowerCase()) && p.id && !fleetUids.has(p.id)) {
            if (!activeMap.has(p.id)) {
              activeMap.set(p.id, {
                id: p.id,
                username: `@${p.username}`,
                name: p.name || p.username,
                source: 'squad_member'
              });
            }
          }
        }
      }
    }
  } catch (e) {
    log(`   ⚠️ Squad scan error: ${e.message}`);
  }

  log(`   • Total active/squad candidates: ${activeMap.size}`);
  return [...activeMap.values()];
}

async function main() {
  log('========================================================================');
  log('🎉 MILESPETE VIP HOUSE PARTY: INSTANT ACTIVE PLAYERS INVITATION DISPATCHER');
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const miles = accounts.find(a => a.user === 'milespete');
  if (!miles || !miles.cookie) {
    log('❌ Miles Pete account or cookie not found!');
    process.exit(1);
  }

  log(`👑 Host: @milespete (${miles.uid})`);

  const activeCandidates = await collectActivePlayers(accounts, miles.cookie);
  log(`🟢 Ready to dispatch party invites to ${activeCandidates.length} active players!`);

  const state = loadState();
  const invitedSet = new Set(state.invited || []);

  let sent = 0;
  let skipped = 0;

  for (let i = 0; i < activeCandidates.length; i++) {
    const p = activeCandidates[i];
    const handle = p.username || p.name || p.id;

    if (invitedSet.has(p.id)) {
      skipped++;
      continue;
    }

    log(`[${i + 1}/${activeCandidates.length}] 💌 Inviting ${handle} (${p.name || ''}) [${p.source}]...`);

    let attempts = 0;
    while (attempts < 3) {
      attempts++;
      const res = await sendPartyInvite(miles.cookie, p.id);

      if (res.status === 200 && res.ok) {
        log(`   ✅ Party invite delivered to ${handle}!`);
        state.invited.push(p.id);
        state.count = state.invited.length;
        invitedSet.add(p.id);
        saveState(state);
        sent++;
        await sleep(SLEEP_MS);
        break;
      } else if (res.status === 429) {
        const errMsg = res.data?.error || res.data?.message || 'Rate limit';
        log(`   ⏳ Cooldown notice: ${errMsg}`);

        if (errMsg.includes('already invited') || errMsg.includes('just invited')) {
          log(`   ℹ️ ${handle} is already invited.`);
          state.invited.push(p.id);
          state.count = state.invited.length;
          invitedSet.add(p.id);
          saveState(state);
          break;
        }

        const match = errMsg.match(/wait\s+(\d+)\s+minute/i);
        if (match) {
          const waitMins = parseInt(match[1], 10);
          log(`   ⏸️ Cooldown: waiting ${waitMins} min...`);
          await sleep((waitMins * 60 + 5) * 1000);
          log(`   ▶️ Resuming now!`);
          continue;
        }

        log(`   ⏳ Backing off 8s...`);
        await sleep(8000);
      } else {
        log(`   ⚠️ Notice (${res.status}): ${JSON.stringify(res.data || res.error || {})}`);
        break;
      }
    }
  }

  log('========================================================================');
  log(`🎉 INVITATION DISPATCH COMPLETE!`);
  log(`   • Newly Invited: ${sent}`);
  log(`   • Already Invited/Skipped: ${skipped}`);
  log(`   • Total Active Invites: ${state.count}`);
  log('========================================================================');
}

main();
