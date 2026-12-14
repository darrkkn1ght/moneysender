const fs = require('fs');
const https = require('https');

async function testCookie(cookie) {
  return new Promise((resolve) => {
    const req = https.get('https://lagoslife.app/api/save', {
      headers: {
        'Cookie': cookie,
        'User-Agent': 'Mozilla/5.0'
      }
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(d);
          if (res.statusCode === 200 && (j.user || j.username)) {
            const u = j.user || j;
            resolve({ ok: true, user: u.username, cash: u.cash });
          } else {
            resolve({ ok: false });
          }
        } catch (e) {
          resolve({ ok: false });
        }
      });
    });
    req.on('error', () => resolve({ ok: false }));
  });
}

async function checkFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, 'utf8');
  let items = [];
  try {
    items = JSON.parse(raw);
  } catch(e) { return; }
  if (!Array.isArray(items)) items = Object.values(items);
  console.log(`Checking ${filePath} (${items.length} items)...`);
  let validCount = 0;
  for (const item of items) {
    const cookie = item.cookie || item;
    if (typeof cookie === 'string' && cookie.includes('ll_')) {
      const r = await testCookie(cookie);
      if (r.ok) {
        console.log(`  -> VALID: @${r.user} (₦${Number(r.cash).toLocaleString()})`);
        validCount++;
      }
    }
  }
  console.log(`Finished ${filePath}: ${validCount} valid sessions found.`);
}

async function run() {
  await checkFile('data/batch_accounts_64_sessions.json');
  await checkFile('harvested_fleet_cookies.json');
}

run();

