import fs from 'node:fs';

const TRANSCRIPT_PATH = 'C:/Users/HomePC/.gemini/antigravity/brain/8c209f46-8a6e-4af1-9d40-d94196ce325d/.system_generated/logs/transcript_full.jsonl';
const PARSED_OUT = './data/accounts_2000_parsed.json';
const SESSIONS_OUT = './data/accounts_2000_sessions.json';
const BATCH64_FILE = './data/batch_accounts_64_sessions.json';
const LLDC_ID = 'b80b966fbd6d4e81a6e1';

const sleep = ms => new Promise(r => setTimeout(r, ms));

function extract2000Accounts() {
  const raw = fs.readFileSync(TRANSCRIPT_PATH, 'utf8');
  // Match both standard markdown rows |1|user|pass|1791... and header-merged rows |**#**<br>219|**Username (u)**<br>user|**Password (p)**<br>pass|
  const map = new Map();

  // Pattern 1: |num|username|password|timestamp
  const re1 = /\|\s*(\d{1,4})\s*\|\s*([A-Za-z0-9_]+)\s*\|\s*(W[A-Za-z0-9!]+)\s*\|\s*(\d{13})/g;
  let m;
  while ((m = re1.exec(raw)) !== null) {
    const idx = Number(m[1]);
    map.set(m[2].toLowerCase(), {
      index: idx,
      username: m[2],
      password: m[3],
      createdAt: Number(m[4])
    });
  }

  // Pattern 2: <br>num|...<br>username|...<br>password|...<br>timestamp
  const re2 = /<br>(\d{1,4})\|\*\*Username \(u\)\*\*<br>([A-Za-z0-9_]+)\|\*\*Password \(p\)\*\*<br>(W[A-Za-z0-9!]+)\|\*\*Timestamp \(at\) \/ Date\*\*<br>(\d{13})/g;
  while ((m = re2.exec(raw)) !== null) {
    const idx = Number(m[1]);
    map.set(m[2].toLowerCase(), {
      index: idx,
      username: m[2],
      password: m[3],
      createdAt: Number(m[4])
    });
  }

  const list = Array.from(map.values()).sort((a, b) => a.index - b.index);
  fs.writeFileSync(PARSED_OUT, JSON.stringify(list, null, 2));
  return list;
}

function extractCookies(res) {
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const parts = [];
  for (const sc of setCookies) {
    const kv = sc.split(';')[0].trim();
    if (kv) parts.push(kv);
  }
  return parts.join('; ');
}

function loadExistingSessions() {
  const map = new Map();
  if (fs.existsSync(BATCH64_FILE)) {
    try {
      const b64 = JSON.parse(fs.readFileSync(BATCH64_FILE, 'utf8'));
      for (const s of b64) {
        if (s.ok && s.cookie) map.set(s.username.toLowerCase(), s);
      }
    } catch {}
  }
  if (fs.existsSync(SESSIONS_OUT)) {
    try {
      const saved = JSON.parse(fs.readFileSync(SESSIONS_OUT, 'utf8'));
      for (const s of saved) {
        if (s.ok && s.cookie) map.set(s.username.toLowerCase(), s);
      }
    } catch {}
  }
  return map;
}

async function loginAndJoin(acc) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const loginRes = await fetch('https://lagoslife.app/api/auth/login', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        body: JSON.stringify({ username: acc.username, password: acc.password })
      });

      if (loginRes.status === 429) {
        await sleep(3000 * attempt);
        continue;
      }

      const loginData = await loginRes.json().catch(() => ({}));
      const cookie = extractCookies(loginRes);

      if (!loginRes.ok || !cookie) {
        return { ...acc, ok: false, error: loginData.error || `HTTP ${loginRes.status}` };
      }

      // Join LLDC Party
      const joinRes = await fetch('https://lagoslife.app/api/parties', {
        method: 'POST',
        headers: {
          cookie,
          'content-type': 'application/json',
          accept: 'application/json',
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        body: JSON.stringify({ op: 'join', party: LLDC_ID })
      });
      const joinData = await joinRes.json().catch(() => ({}));

      return {
        index: acc.index,
        username: acc.username,
        password: acc.password,
        uid: loginData.user?.id || loginData.id,
        cookie,
        joinedLLDC: joinRes.ok,
        joinStatus: joinRes.status,
        joinMsg: joinData.ok ? 'JOINED_LLDC' : (joinData.error || ''),
        ok: true
      };
    } catch (e) {
      if (attempt === 3) {
        return { ...acc, ok: false, error: e.message };
      }
      await sleep(2000);
    }
  }
}

async function main() {
  const accounts = extract2000Accounts();
  console.log(`================================================================`);
  console.log(`🚀 EXTRACTED ${accounts.length} / 2000 ACCOUNTS FROM BACKUP TABLE`);
  console.log(`================================================================`);

  const sessionMap = loadExistingSessions();
  console.log(`📦 Loaded ${sessionMap.size} previously authenticated sessions.`);

  const CONCURRENCY = 12;
  let joinedCount = Array.from(sessionMap.values()).filter(s => s.joinedLLDC).length;
  let processed = 0;

  const todo = accounts.filter(a => !sessionMap.has(a.username.toLowerCase()));
  console.log(`⚡ Remaining accounts to authenticate & join LLDC: ${todo.length}`);

  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const batch = todo.slice(i, i + CONCURRENCY);
    const batchRes = await Promise.all(batch.map(acc => loginAndJoin(acc)));

    for (const r of batchRes) {
      processed++;
      if (r && r.ok) {
        sessionMap.set(r.username.toLowerCase(), r);
        if (r.joinedLLDC) joinedCount++;
      }
    }

    const allSaved = Array.from(sessionMap.values()).sort((a, b) => (a.index || 0) - (b.index || 0));
    fs.writeFileSync(SESSIONS_OUT, JSON.stringify(allSaved, null, 2));

    if (processed % 48 === 0 || i + CONCURRENCY >= todo.length) {
      console.log(`[${new Date().toLocaleTimeString()}] ✅ Progress: ${sessionMap.size}/${accounts.length} logged in | Newly Joined LLDC: ${joinedCount}`);
    }
    await sleep(600);
  }

  console.log(`================================================================`);
  console.log(`🎉 ALL ${sessionMap.size}/${accounts.length} ACCOUNTS LOGGED IN & SAVED!`);
  console.log(`   • Newly Joined LLDC: ${joinedCount}`);
  console.log(`   • Saved File: ${SESSIONS_OUT}`);
  console.log(`================================================================`);
}

main().catch(console.error);

