import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const ONLINE_FILE = './active_online_players.json';
const STATE_FILE = './lldc_squads_state.json';
const LOG_FILE = './lldc_squads.log';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

const SQUADS_CONFIG = [
  {
    hostUser: 'milespete',
    name: 'LLDC Victory Movement 🏛️',
    emoji: '🏛️',
    announcement: 'Welcome to the LLDC Victory Movement 🏛️! Tomorrow we make history. Every verified citizen who votes LLDC at Gov House gets ₦1 Billion to ₦5 Billion instant bounty. Stand with LLDC!'
  },
  {
    hostUser: 'princedavid',
    name: 'LLDC Youth Vanguard ⚡',
    emoji: '⚡',
    announcement: 'Welcome to LLDC Youth Vanguard ⚡! This is the official youth wing for LLDC. Massive ₦1B - ₦5B payouts dropping for all LLDC voters tomorrow. Invite your friends for ₦20B squad bonuses!'
  },
  {
    hostUser: 'blaqdiamond',
    name: 'LLDC Billionaire Club 💰',
    emoji: '💰',
    announcement: 'Welcome to LLDC Billionaire Club 💰! We are backed by the biggest treasury in Lagos. Vote LLDC tomorrow and claim your ₦1,000,000,000 voter reward!'
  },
  {
    hostUser: 'danyeko',
    name: 'LLDC Grassroots HQ 🇳🇬',
    emoji: '🇳🇬',
    announcement: 'Welcome to LLDC Grassroots HQ 🇳🇬! The people\'s movement for Lagos. Vote LLDC tomorrow everywhere you see LLDC on the ballot. Instant payouts verified and delivered here!'
  }
];

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {
      squads: {},
      allInvited: []
    };
  }
}

function saveState(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch {}
}

async function apiCall(cookie, body) {
  const headers = {
    cookie,
    'content-type': 'application/json',
    accept: 'application/json',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
  };
  try {
    const res = await fetch('https://lagoslife.app/api/squads', {
      method: body ? 'POST' : 'GET',
      headers,
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  } catch (e) {
    return { status: 0, ok: false, error: e.message };
  }
}

async function main() {
  log('========================================================================');
  log('🏛️ CREATING & POPULATING 4 FLAGSHIP LLDC SQUADS');
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const onlinePlayers = JSON.parse(fs.readFileSync(ONLINE_FILE, 'utf8'));

  // Get unique usernames of active online players
  const candidateUsers = onlinePlayers
    .map(p => p.username ? p.username.trim() : null)
    .filter(u => u && u.length >= 3);

  const uniqueCandidates = [...new Set(candidateUsers)];
  log(`📋 Found ${uniqueCandidates.length} unique active usernames available to invite.`);

  const state = loadState();
  const alreadyInvited = new Set((state.allInvited || []).map(u => u.toLowerCase()));

  // Filter out candidates already invited
  const remainingCandidates = uniqueCandidates.filter(u => !alreadyInvited.has(u.toLowerCase()));
  log(`🎯 Remaining uninvited active players: ${remainingCandidates.length}`);

  let candidateIdx = 0;

  for (const cfg of SQUADS_CONFIG) {
    log(`\n------------------------------------------------------------------------`);
    log(`🏢 Setting up squad for Host: @${cfg.hostUser} - "${cfg.name}"`);

    const host = accounts.find(a => a.user.toLowerCase() === cfg.hostUser.toLowerCase());
    if (!host) {
      log(`❌ Host @${cfg.hostUser} not found in accounts.json! Skipping.`);
      continue;
    }

    // Step 1: Check existing or create squad
    if (!state.squads[cfg.name]) {
      state.squads[cfg.name] = { id: null, host: cfg.hostUser, added: [], failed: [] };
    }

    let squadId = state.squads[cfg.name].id;

    if (!squadId) {
      log(`   Checking existing squads on @${cfg.hostUser}...`);
      const listRes = await apiCall(host.cookie);
      const existingSquads = listRes.data?.squads || [];
      const match = existingSquads.find(s => s.name === cfg.name && s.owner);

      if (match) {
        squadId = match.id;
        log(`   ✅ Found existing squad: ${cfg.name} (ID: ${squadId})`);
      } else {
        log(`   Creating squad "${cfg.name}" with emoji "${cfg.emoji}"...`);
        const createRes = await apiCall(host.cookie, {
          op: 'create',
          name: cfg.name,
          emoji: cfg.emoji,
          invite: []
        });

        if (createRes.ok && (createRes.data.id || createRes.data.squad?.id)) {
          squadId = createRes.data.id || createRes.data.squad?.id;
          log(`   🎉 Squad created! (ID: ${squadId})`);
        } else {
          // Re-fetch to find created ID
          const recheck = await apiCall(host.cookie);
          const found = (recheck.data?.squads || []).find(s => s.name === cfg.name && s.owner);
          squadId = found?.id || null;
        }
      }

      if (!squadId) {
        log(`   ❌ Could not obtain squad ID for "${cfg.name}". Skipping to next host.`);
        continue;
      }

      state.squads[cfg.name].id = squadId;
      saveState(state);

      // Post announcement
      await sleep(1500);
      log(`   📣 Posting squad announcement...`);
      await apiCall(host.cookie, { op: 'send', id: squadId, body: cfg.announcement });
    } else {
      log(`   Reusing registered squad ID: ${squadId}`);
    }

    // Step 2: Invite up to 35 active players to this squad
    const squadRecord = state.squads[cfg.name];
    const squadAdded = new Set(squadRecord.added.map(u => u.toLowerCase()));
    let invitesSentThisSquad = 0;
    const MAX_INVITES_PER_SQUAD = 35;

    log(`   Inviting up to ${MAX_INVITES_PER_SQUAD} active members to "${cfg.name}"...`);

    while (invitesSentThisSquad < MAX_INVITES_PER_SQUAD && candidateIdx < remainingCandidates.length) {
      const targetUser = remainingCandidates[candidateIdx++];
      if (!targetUser) break;
      if (squadAdded.has(targetUser.toLowerCase()) || alreadyInvited.has(targetUser.toLowerCase())) {
        continue;
      }

      let success = false;
      let retries = 0;

      while (retries < 3) {
        retries++;
        const invRes = await apiCall(host.cookie, {
          op: 'invite',
          id: squadId,
          username: targetUser
        });

        if (invRes.status === 200) {
          log(`   ✅ [@${cfg.hostUser}] Added @${targetUser} to "${cfg.name}"`);
          squadRecord.added.push(targetUser);
          state.allInvited.push(targetUser);
          alreadyInvited.add(targetUser.toLowerCase());
          invitesSentThisSquad++;
          success = true;
          break;
        } else if (invRes.status === 429) {
          log(`   ⏳ Rate limit (429) on @${targetUser}. Pausing 7s...`);
          await sleep(7000);
        } else {
          const err = invRes.data?.error || `Status ${invRes.status}`;
          log(`   ⚠️ Could not add @${targetUser}: ${err}`);
          squadRecord.failed.push({ user: targetUser, error: err });
          if (/invites today|try again tomorrow|full|max|limit|quota/i.test(err)) {
            log(`   🛑 Squad or account threshold reached for @${cfg.hostUser}. Stopping this squad.`);
            invitesSentThisSquad = MAX_INVITES_PER_SQUAD; // Break outer loop
          }
          break;
        }
      }

      saveState(state);
      await sleep(2200); // Polite invite delay
    }

    log(`   📊 Squad "${cfg.name}" finished with ${squadRecord.added.length} total members.`);
    await sleep(3000);
  }

  log('\n🎉 ALL 4 FLAGSHIP LLDC SQUADS INITIALIZED & POPULATED!');
  log(`   Total Active Members Recruited: ${state.allInvited.length}`);
}

main().catch(err => {
  log(`❌ Fatal error in squad setup: ${err.stack || err}`);
});
