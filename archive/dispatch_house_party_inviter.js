import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const STATE_FILE = './house_party_live_invites_state.json';
const LOG_FILE = './house_party_live_invites.log';
const DELAY_MS = 2500;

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
    return { invited: {}, failed: {} };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function sendHouseInvite(cookie, toUid) {
  try {
    const res = await fetch('https://lagoslife.app/api/invite', {
      method: 'POST',
      headers: {
        'cookie': cookie,
        'content-type': 'application/json',
        'accept': 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ to: toUid })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  }
}

async function getCurrentlyInHouse(cookie, hostUid) {
  const currentSet = new Set();
  try {
    const roomRes = await fetch(`https://lagoslife.app/api/room?host=${hostUid}&since=0`, {
      headers: { cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
    });
    if (roomRes.ok) {
      const data = await roomRes.json();
      (data.messages || []).forEach(m => {
        if (m.from) currentSet.add(m.from);
      });
    }
  } catch {}

  try {
    const sprayRes = await fetch(`https://lagoslife.app/api/spray/party?host=${hostUid}`, {
      headers: { cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
    });
    if (sprayRes.ok) {
      const sData = await sprayRes.json();
      (sData.recent || []).forEach(s => {
        if (s.from) currentSet.add(s.from);
        if (s.to) currentSet.add(s.to);
      });
    }
  } catch {}

  return currentSet;
}

async function main() {
  log('========================================================================');
  log('🎉 MILESPETE LIVE HOUSE PARTY INVITATION ENGINE (BANANA ISLAND)');
  log('   Priority: Online Female Players & Contacts (Excluding Current Guests)');
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const miles = accounts.find(a => a.user === 'milespete' || a.id === 'acc_1');

  if (!miles || !miles.cookie) {
    log('❌ Miles Pete session cookie not found!');
    process.exit(1);
  }

  const cookie = miles.cookie;

  // 1. Identify who is already in the house
  log('🔍 Scanning who is already in your house right now...');
  const currentGuests = await getCurrentlyInHouse(cookie, miles.uid);
  currentGuests.add(miles.uid); // Exclude self
  log(`🏠 Detected ${currentGuests.size - 1} guests currently inside your house (will NOT be invited).`);

  // 2. Fetch all candidates from inbox & contacts
  log('📡 Pulling candidate players from inbox, active feeds & master contacts...');
  const candidatesMap = new Map();

  // A. Inbox & Message requests (has gender & online status!)
  try {
    const msgRes = await fetch('https://lagoslife.app/api/messages', {
      headers: { cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
    });
    if (msgRes.ok) {
      const msgData = await msgRes.json();
      (msgData.threads || []).forEach(t => {
        if (!t.id || currentGuests.has(t.id)) return;
        const isFemale = t.look?.body === 'f';
        const isOnline = Boolean(t.online);
        candidatesMap.set(t.id, {
          uid: t.id,
          username: t.username || 'unknown',
          name: t.name || t.username,
          isFemale,
          isOnline,
          priority: isFemale && isOnline ? 1 : (isFemale ? 2 : (isOnline ? 3 : 4))
        });
      });
    }
  } catch (e) {
    log('⚠️ Messages candidate pull error: ' + e.message);
  }

  // B. Master Contacts list
  const contactsFile = './all_contacts_combined.json';
  if (fs.existsSync(contactsFile)) {
    try {
      const master = JSON.parse(fs.readFileSync(contactsFile, 'utf8'));
      master.forEach(c => {
        const uid = c.uid || c.id;
        if (!uid || currentGuests.has(uid) || candidatesMap.has(uid)) return;
        candidatesMap.set(uid, {
          uid,
          username: c.username || c.user || 'player',
          name: c.name || c.username,
          isFemale: false, // Unknown
          isOnline: false,
          priority: 4
        });
      });
    } catch {}
  }

  // C. Discovered active online players
  const onlineFile = './active_online_players.json';
  if (fs.existsSync(onlineFile)) {
    try {
      const activeData = JSON.parse(fs.readFileSync(onlineFile, 'utf8'));
      const activeList = Array.isArray(activeData) ? activeData : (activeData.players || []);
      activeList.forEach(p => {
        const uid = p.id || p.uid;
        if (!uid || currentGuests.has(uid) || candidatesMap.has(uid)) return;
        const isFemale = p.look?.body === 'f' || p.gender === 'f';
        candidatesMap.set(uid, {
          uid,
          username: p.username || 'player',
          name: p.name || p.username,
          isFemale,
          isOnline: true,
          priority: isFemale ? 1 : 3
        });
      });
    } catch {}
  }

  const allCandidates = Array.from(candidatesMap.values());
  // Sort: Priority 1 (Online Girls) -> Priority 2 (Girls) -> Priority 3 (Online) -> Priority 4 (Others)
  allCandidates.sort((a, b) => a.priority - b.priority);

  const girlsOnlineCount = allCandidates.filter(c => c.priority === 1).length;
  const girlsCount = allCandidates.filter(c => c.isFemale).length;

  log(`📋 Found ${allCandidates.length} total eligible players to invite:`);
  log(`   💖 Online Female Players: ${girlsOnlineCount}`);
  log(`   👩 Total Female Players: ${girlsCount}`);

  const state = loadState();
  let invitedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < allCandidates.length; i++) {
    const candidate = allCandidates[i];
    const username = `@${candidate.username}`;
    const uid = candidate.uid;

    if (state.invited[uid]) {
      skippedCount++;
      continue;
    }

    const tag = candidate.isFemale ? (candidate.isOnline ? '💖 [GIRL - ONLINE]' : '👩 [GIRL]') : (candidate.isOnline ? '🟢 [ONLINE]' : '👥');
    log(`[${i + 1}/${allCandidates.length}] ${tag} Inviting ${username} (${candidate.name})...`);

    const res = await sendHouseInvite(cookie, uid);

    if (res.ok && res.data?.ok) {
      log(`   ✅ House invite sent successfully to ${username}!`);
      state.invited[uid] = {
        at: new Date().toISOString(),
        username: candidate.username,
        isFemale: candidate.isFemale,
        isOnline: candidate.isOnline
      };
      saveState(state);
      invitedCount++;
    } else {
      const errMsg = res.data?.error || `HTTP ${res.status}`;
      log(`   ⚠️ Notice for ${username}: ${errMsg}`);
      state.failed[uid] = {
        at: new Date().toISOString(),
        username: candidate.username,
        error: errMsg
      };
      saveState(state);
      failedCount++;

      if (errMsg.toLowerCase().includes('too many') || res.status === 429) {
        log(`   ⏳ Rate limit pause: waiting 25s before next invite...`);
        await sleep(25000);
      }
    }

    await sleep(DELAY_MS);
  }

  log('========================================================================');
  log('🎉 HOUSE PARTY INVITATION RUN COMPLETE:');
  log(`   ✅ Successfully Invited: ${invitedCount}`);
  log(`   ⏭️ Already Invited: ${skippedCount}`);
  log(`   ⚠️ Failed: ${failedCount}`);
  log('========================================================================');
}

main().catch(err => log('Fatal error: ' + (err.stack || err.message)));

