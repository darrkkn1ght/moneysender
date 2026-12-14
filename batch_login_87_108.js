const fs = require('fs');
const path = require('path');

const ACCOUNTS_INPUT = [
  { index: 87, username: "Bisi95", password: "Wepu5nj4892k9!" },
  { index: 88, username: "DeleNwo11", password: "W0hox58ywjg9d9!" },
  { index: 89, username: "oluwaseunaderinto0", password: "Wfyb4xndjppi9!" },
  { index: 90, username: "Musa57", password: "W03ljbpsh2q0i9!" },
  { index: 91, username: "Obi59", password: "W7cgjhflqxo59!" },
  { index: 92, username: "Musa36", password: "Wko70tq3wit9!" },
  { index: 93, username: "Folake99", password: "Wewzryo814af9!" },
  { index: 94, username: "Blessingolaniyi0", password: "W71kx0t57p1q9!" },
  { index: 95, username: "Segun_suleiman", password: "Wrowrb99xw8g9!" },
  { index: 96, username: "olaolawale", password: "W42ko5kzetb99!" },
  { index: 97, username: "Segun_olanrewaju", password: "Wbcxpf78ac5c9!" },
  { index: 98, username: "Amaka_Bakare", password: "Wcnk58fj95889!" },
  { index: 99, username: "Nkechi_olaniyi", password: "W94437opgwpl9!" },
  { index: 100, username: "ola_ogundele", password: "Wvu4fejauc49!" },
  { index: 101, username: "oluwaseun_x", password: "Wi5no94bgg29!" },
  { index: 102, username: "PreciousAdeleke0", password: "Wj94dd5a8c9!" },
  { index: 103, username: "Kemi_olaniyi", password: "W3w4cg26cb1d9!" },
  { index: 104, username: "Gift_Okafor", password: "Wwqxye0httw9!" },
  { index: 105, username: "Emeka_olanrewaju", password: "Wptgswbsk97g9!" },
  { index: 106, username: "IbrahimOlawale007", password: "Wookcvcf8oqd9!" },
  { index: 107, username: "nnamdiUmar1", password: "Wz8id1f0z7ye9!" },
  { index: 108, username: "Ayo_Uche", password: "Wmbjixzjhfz9!" }
];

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

async function fetchWithRetry(url, options, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (res.status === 429) {
        console.log(`[Rate limited 429] Waiting ${attempt * 2000}ms...`);
        await sleep(attempt * 2000);
        continue;
      }
      return res;
    } catch (err) {
      if (attempt === maxRetries) throw err;
      console.log(`[Network Error: ${err.message}] Retrying in 1500ms...`);
      await sleep(1500);
    }
  }
}

async function loginAccount(acc) {
  console.log(`Logging in [${acc.index}] @${acc.username}...`);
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
    console.error(`❌ Failed login for @${acc.username}:`, loginRes.status, loginData);
    return { ...acc, ok: false, status: loginRes.status, error: loginData.error || 'Login failed' };
  }

  // Fetch account data via /api/save to get character details & owner UID
  await sleep(400);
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

    if (saveRes.ok) {
      const saveData = await saveRes.json();
      owner = saveData.game?.owner || saveData.user?.id || null;
      simName = saveData.game?.sim?.name || acc.username;
      money = saveData.game?.money || 0;
    }
  } catch (err) {
    console.warn(`Could not fetch /api/save for @${acc.username}:`, err.message);
  }

  console.log(`✅ Success: @${acc.username} (UID: ${owner}, Name: ${simName}, Money: ₦${money.toLocaleString()})`);
  return {
    ...acc,
    ok: true,
    uid: owner,
    simName,
    money,
    cookie
  };
}

async function main() {
  console.log(`Starting login for ${ACCOUNTS_INPUT.length} accounts...\n`);
  const results = [];

  for (let i = 0; i < ACCOUNTS_INPUT.length; i++) {
    const res = await loginAccount(ACCOUNTS_INPUT[i]);
    results.push(res);
    await sleep(600); // polite spacing
  }

  const successful = results.filter(r => r.ok);
  console.log(`\nFinished: ${successful.length}/${results.length} accounts logged in successfully.`);

  // Save full results log
  const logPath = path.join(__dirname, 'data', 'accounts_87_108_sessions.json');
  fs.writeFileSync(logPath, JSON.stringify(results, null, 2));
  console.log(`Wrote session data to ${logPath}`);

  // Now update data/accounts.json
  const accountsFile = path.join(__dirname, 'data', 'accounts.json');
  let currentAccounts = [];
  if (fs.existsSync(accountsFile)) {
    try {
      currentAccounts = JSON.parse(fs.readFileSync(accountsFile, 'utf8'));
    } catch (e) {
      currentAccounts = [];
    }
  }

  const existingUsers = new Set(currentAccounts.map(a => (a.user || '').toLowerCase()));
  let addedCount = 0;

  for (const s of successful) {
    if (existingUsers.has(s.username.toLowerCase())) {
      // Update cookie if already exists
      const existing = currentAccounts.find(a => (a.user || '').toLowerCase() === s.username.toLowerCase());
      if (existing) {
        existing.cookie = s.cookie;
        if (s.uid) existing.uid = s.uid;
        existing.password = s.password;
        console.log(`Updated existing account @${s.username} in accounts.json`);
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

  fs.writeFileSync(accountsFile, JSON.stringify(currentAccounts, null, 2));
  console.log(`Updated ${accountsFile}: ${addedCount} new accounts added. Total accounts now: ${currentAccounts.length}`);
}

main().catch(console.error);

