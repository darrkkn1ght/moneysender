const fs = require('fs');
const https = require('https');

async function testCookie(cookie) {
  return new Promise((resolve) => {
    const req = https.get('https://lagoslife.app/api/save', {
      headers: {
        'Cookie': cookie,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      }
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(d);
          if (res.statusCode === 200 && (j.user || j.username)) {
            const u = j.user || j;
            resolve({ ok: true, user: u.username, name: u.name, cash: u.cash, pin: u.pin });
          } else {
            resolve({ ok: false, status: res.statusCode, error: j.error || 'auth failed' });
          }
        } catch (e) {
          resolve({ ok: false, status: res.statusCode, error: 'JSON error' });
        }
      });
    });
    req.on('error', err => resolve({ ok: false, error: err.message }));
  });
}

async function main() {
  const accountsFile = 'data/accounts.json';
  if (fs.existsSync(accountsFile)) {
    const accs = JSON.parse(fs.readFileSync(accountsFile, 'utf8'));
    console.log('=== Checking data/accounts.json ===');
    for (let i = 0; i < accs.length; i++) {
      const a = accs[i];
      const r = await testCookie(a.cookie);
      if (r.ok) {
        console.log(`[${i}] @${r.user} (${r.name}): ACTIVE | Balance: ₦${Number(r.cash).toLocaleString()} | PIN: ${r.pin}`);
      } else {
        console.log(`[${i}] @${a.user || a.name}: EXPIRED (${r.error})`);
      }
    }
  }
}

main();
