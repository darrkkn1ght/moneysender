const fs = require('fs');
const path = require('path');

const BACKUP_FILE = 'c:/Users/HomePC/Downloads/accs-backup-2000.md';
const ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');
const SESSIONS_OUT = path.join(__dirname, 'data', 'accounts_209_708_sessions.json');
const FLEET_OUT = path.join(__dirname, 'data', 'followers_fleet_500.json');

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
        const waitTime = attempt * 2000;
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

    // Try fetching /api/save to get character UID & display name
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

async function runPool(items, concurrency, workerFn, onProgress) {
  const results = [];
  let index = 0;
  let done = 0;

  async function next() {
    while (index < items.length) {
      const current = items[index++];
      const res = await workerFn(current);
      results.push(res);
      done++;
      if (done % 50 === 0 || done === items.length) {
        onProgress(done, items.length);
      }
      await sleep(150); // slight spacing between requests in same worker
    }
  }

  const workers = Array.from({ length: concurrency }, () => next());
  await Promise.all(workers);
  return results;
}

async function main() {
  console.log(`Loading accounts from ${BACKUP_FILE}...`);
  const content = fs.readFileSync(BACKUP_FILE, 'utf8');
  const re = /\|\s*(\d+)\s*\|\s*([A-Za-z0-9_]+)\s*\|\s*([^|\s]+)\s*\|\s*([^|]+)\|/g;
  let m;
  const allParsed = [];
  while ((m = re.exec(content)) !== null) {
    const idx = parseInt(m[1], 10);
    if (!isNaN(idx)) allParsed.push({ index: idx, username: m[2], password: m[3] });
  }

  const startIdx = allParsed.findIndex(a => a.index === 209);
  if (startIdx === -1) {
    console.error('Index 209 not found!');
    process.exit(1);
  }

  const targetAccounts = allParsed.slice(startIdx, startIdx + 500);
  console.log(`Targeting 500 accounts: from #${targetAccounts[0].index} @${targetAccounts[0].username} to #${targetAccounts[targetAccounts.length - 1].index} @${targetAccounts[targetAccounts.length - 1].username}`);

  console.log('Starting parallel login with concurrency = 6...\n');
  const startTime = Date.now();

  const results = await runPool(targetAccounts, 6, processAccount, (done, total) => {
    const elapsed = Math.round((Date.now() - startTime) / 1000);
    console.log(`⚡ Progress: ${done}/${total} accounts processed (${elapsed}s elapsed)`);
  });

  const successful = results.filter(r => r.ok).sort((a, b) => a.index - b.index);
  const totalElapsed = Math.round((Date.now() - startTime) / 1000);
  console.log(`\n🎉 Finished in ${totalElapsed}s: ${successful.length}/${targetAccounts.length} accounts logged in successfully.`);

  // Write session outputs
  fs.writeFileSync(SESSIONS_OUT, JSON.stringify(successful, null, 2));
  console.log(`Wrote session archive to: ${SESSIONS_OUT}`);

  // Also save simplified follower fleet file for rapid follower/liker bots
  const followerFleet = successful.map(s => ({
    username: s.username,
    uid: s.uid,
    cookie: s.cookie
  }));
  fs.writeFileSync(FLEET_OUT, JSON.stringify(followerFleet, null, 2));
  console.log(`Wrote follower fleet (${followerFleet.length} accounts) to: ${FLEET_OUT}`);

  // Update data/accounts.json
  let currentAccounts = [];
  if (fs.existsSync(ACCOUNTS_FILE)) {
    try {
      currentAccounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
    } catch (e) {
      currentAccounts = [];
    }
  }

  const existingUsers = new Set(currentAccounts.map(a => (a.user || '').toLowerCase()));
  let addedCount = 0;

  for (const s of successful) {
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
      addedCount++;
    }
  }

  fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(currentAccounts, null, 2));
  console.log(`Updated ${ACCOUNTS_FILE}: ${addedCount} new accounts added. Total accounts now: ${currentAccounts.length}`);
}

main().catch(console.error);

