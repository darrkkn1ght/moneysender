const fs = require('fs');
const path = require('path');

const BACKUP_FILE = 'c:/Users/HomePC/Downloads/accs-backup-2000.md';
const ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');
const SESSIONS_DIR = path.join(__dirname, 'data');
const SESSIONS_OUT = path.join(SESSIONS_DIR, 'accounts_remaining_1372_sessions.json');
const FLEET_ALL_OUT = path.join(SESSIONS_DIR, 'followers_fleet_all.json');

const sleep = ms => new Promise(r => setTimeout(r, ms));

function extractCookies(res) {
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const parts = [];
  for (const sc of setCookies) {
    const kv = sc.split(';')[0].trim();
    if (kv) parts.push(kv);
  }
  return parts.join('; ');
}

async function fetchWithRetry(url, options, maxRetries = 4) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (res.status === 429) {
        const waitTime = attempt * 2500;
        console.log(`[429 Rate limit] waiting ${waitTime}ms...`);
        await sleep(waitTime);
        continue;
      }
      return res;
    } catch (err) {
      if (attempt === maxRetries) throw err;
      await sleep(1000 * attempt);
    }
  }
}

async function processAccount(acc) {
  try {
    const loginRes = await fetchWithRetry('https://lagoslife.app/api/auth/login', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36'
      },
      body: JSON.stringify({ username: acc.username, password: acc.password })
    });

    const cookie = extractCookies(loginRes);
    const loginData = await loginRes.json().catch(() => ({}));

    if (!loginRes.ok || !cookie) {
      return { ...acc, ok: false, status: loginRes.status, error: loginData.error || 'Login failed' };
    }

    let owner = null;
    let simName = acc.username;
    let money = 0;

    try {
      const saveRes = await fetchWithRetry('https://lagoslife.app/api/save', {
        headers: {
          'accept': 'application/json',
          'cookie': cookie,
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });
      if (saveRes && saveRes.ok) {
        const saveData = await saveRes.json();
        owner = saveData.game?.owner || saveData.user?.id || null;
        simName = saveData.game?.sim?.name || acc.username;
        money = saveData.game?.money || 0;
      }
    } catch (e) {}

    return {
      index: acc.index,
      username: acc.username,
      password: acc.password,
      uid: owner,
      simName,
      money,
      cookie,
      ok: true
    };
  } catch (err) {
    return { ...acc, ok: false, error: err.message };
  }
}

function saveCheckpoint(allSuccessful, remainingTotal) {
  // Update data/accounts.json incrementally
  let currentAccounts = [];
  if (fs.existsSync(ACCOUNTS_FILE)) {
    try {
      currentAccounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
    } catch (e) {
      currentAccounts = [];
    }
  }

  const existingUsers = new Set(currentAccounts.map(a => (a.user || '').toLowerCase()));
  let added = 0;

  for (const s of allSuccessful) {
    if (existingUsers.has(s.username.toLowerCase())) {
      const existing = currentAccounts.find(a => (a.user || '').toLowerCase() === s.username.toLowerCase());
      if (existing) {
        existing.cookie = s.cookie;
        if (s.uid) existing.uid = s.uid;
        existing.password = s.password;
      }
    } else {
      const nextId = `acc_${currentAccounts.length + 1}`;
      currentAccounts.push({
        id: nextId,
        name: `${s.simName || s.username} (@${s.username})`,
        user: s.username,
        uid: s.uid || '',
        cookie: s.cookie,
        password: s.password
      });
      existingUsers.add(s.username.toLowerCase());
      added++;
    }
  }

  fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(currentAccounts, null, 2));

  // Write all fleet sessions
  const fullFleet = currentAccounts.map(a => ({
    username: a.user,
    uid: a.uid,
    cookie: a.cookie
  }));
  fs.writeFileSync(FLEET_ALL_OUT, JSON.stringify(fullFleet, null, 2));

  // Save partial sessions file
  fs.writeFileSync(SESSIONS_OUT, JSON.stringify(allSuccessful, null, 2));
}

async function main() {
  console.log(`Parsing accounts from ${BACKUP_FILE}...`);
  const content = fs.readFileSync(BACKUP_FILE, 'utf8');
  const re = /\|\s*(\d+)\s*\|\s*([A-Za-z0-9_]+)\s*\|\s*([^|\s]+)\s*\|\s*([^|]+)\|/g;
  let m;
  const docAccounts = [];
  while ((m = re.exec(content)) !== null) {
    const idx = parseInt(m[1], 10);
    if (!isNaN(idx)) docAccounts.push({ index: idx, username: m[2], password: m[3] });
  }

  const currentAccounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const currentSet = new Set(currentAccounts.map(a => (a.user || '').toLowerCase()));

  const pendingAccounts = docAccounts.filter(a => !currentSet.has(a.username.toLowerCase()));
  console.log(`Current accounts in registry: ${currentAccounts.length}`);
  console.log(`Pending accounts to authenticate: ${pendingAccounts.length}`);

  if (pendingAccounts.length === 0) {
    console.log('All accounts are already processed!');
    return;
  }

  const CONCURRENCY = 10;
  console.log(`Starting pool with ${CONCURRENCY} workers...\n`);

  const startTime = Date.now();
  const successfulResults = [];
  let index = 0;
  let completed = 0;

  async function worker() {
    while (index < pendingAccounts.length) {
      const acc = pendingAccounts[index++];
      const res = await processAccount(acc);
      if (res.ok) {
        successfulResults.push(res);
      } else {
        console.warn(`[Fail] @${acc.username}: ${res.error || res.status}`);
      }
      completed++;

      if (completed % 100 === 0 || completed === pendingAccounts.length) {
        const elapsed = Math.round((Date.now() - startTime) / 1000);
        console.log(`⚡ Milestone: ${completed}/${pendingAccounts.length} processed (${successfulResults.length} ok) in ${elapsed}s`);
        saveCheckpoint(successfulResults, pendingAccounts.length);
      } else if (completed % 50 === 0) {
        saveCheckpoint(successfulResults, pendingAccounts.length);
      }

      await sleep(120);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  // Final checkpoint
  saveCheckpoint(successfulResults, pendingAccounts.length);

  const totalElapsed = Math.round((Date.now() - startTime) / 1000);
  console.log(`\n🎉 BATCH COMPLETE in ${totalElapsed}s:`);
  console.log(`- Successfully authenticated: ${successfulResults.length}/${pendingAccounts.length}`);
  console.log(`- Final registry size in ${ACCOUNTS_FILE}: ${JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8')).length}`);
  console.log(`- Full follower fleet in ${FLEET_ALL_OUT}: ${JSON.parse(fs.readFileSync(FLEET_ALL_OUT, 'utf8')).length}`);
}

main().catch(err => {
  console.error('Fatal batch error:', err);
  process.exit(1);
});

