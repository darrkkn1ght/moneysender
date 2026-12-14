const fs = require('fs');
const path = require('path');

const BACKUP_FILE = 'c:/Users/HomePC/Downloads/accs-backup-2000.md';
const ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');
const SESSIONS_OUT = path.join(__dirname, 'data', 'accounts_109_208_sessions.json');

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
        console.log(`[429 Rate limit] backing off for ${waitTime}ms...`);
        await sleep(waitTime);
        continue;
      }
      return res;
    } catch (err) {
      if (attempt === maxRetries) throw err;
      await sleep(1500 * attempt);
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
      console.error(`❌ Login failed [${acc.index}] @${acc.username}:`, loginRes.status, loginData);
      return { ...acc, ok: false, status: loginRes.status, error: loginData.error || 'Login failed' };
    }

    // Save profile details
    let owner = null;
    let simName = acc.username;
    let money = 0;

    await sleep(250);

    try {
      const saveRes = await fetchWithRetry('https://lagoslife.app/api/save', {
        headers: {
          'accept': 'application/json',
          'cookie': cookie,
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });
      if (saveRes.ok) {
        const saveData = await saveRes.json();
        owner = saveData.game?.owner || saveData.user?.id || null;
        simName = saveData.game?.sim?.name || acc.username;
        money = saveData.game?.money || 0;
      }
    } catch (e) {}

    console.log(`✅ [${acc.index}] @${acc.username}: UID=${owner || 'n/a'}, Name=${simName}, Balance=₦${money.toLocaleString()}`);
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
    console.error(`❌ Unexpected error [${acc.index}] @${acc.username}:`, err.message);
    return { ...acc, ok: false, error: err.message };
  }
}

async function runPool(items, concurrency, workerFn) {
  const results = [];
  let index = 0;

  async function next() {
    while (index < items.length) {
      const current = items[index++];
      const res = await workerFn(current);
      results.push(res);
      await sleep(300); // jitter
    }
  }

  const workers = Array.from({ length: concurrency }, () => next());
  await Promise.all(workers);
  return results;
}

async function main() {
  console.log(`Reading ${BACKUP_FILE}...`);
  const content = fs.readFileSync(BACKUP_FILE, 'utf8');
  const re = /\|\s*(\d+)\s*\|\s*([A-Za-z0-9_]+)\s*\|\s*([^|\s]+)\s*\|\s*([^|]+)\|/g;
  let m;
  const allParsed = [];
  while ((m = re.exec(content)) !== null) {
    const idx = parseInt(m[1], 10);
    if (!isNaN(idx)) allParsed.push({ index: idx, username: m[2], password: m[3] });
  }

  const startIdx = allParsed.findIndex(a => a.index === 109);
  if (startIdx === -1) {
    console.error('Could not find index 109 in backup!');
    process.exit(1);
  }

  const targetAccounts = allParsed.slice(startIdx, startIdx + 100);
  console.log(`Found ${targetAccounts.length} target accounts (from #${targetAccounts[0].index} @${targetAccounts[0].username} to #${targetAccounts[targetAccounts.length - 1].index} @${targetAccounts[targetAccounts.length - 1].username})`);

  console.log('Logging in with concurrency of 3...\n');
  const results = await runPool(targetAccounts, 3, processAccount);

  const successful = results.filter(r => r.ok).sort((a, b) => a.index - b.index);
  console.log(`\nFinished pool: ${successful.length}/${targetAccounts.length} accounts authenticated successfully.`);

  // Write session results
  fs.writeFileSync(SESSIONS_OUT, JSON.stringify(successful, null, 2));
  console.log(`Wrote session file: ${SESSIONS_OUT}`);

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
        name: `${s.simName} (@${s.username})`,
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

