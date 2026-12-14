import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));

async function checkAll() {
  console.log("Testing live status of all 10 fleet accounts...\n");
  for (const a of accounts) {
    try {
      const res = await fetch('https://lagoslife.app/api/save', {
        headers: { cookie: a.cookie, 'user-agent': 'Mozilla/5.0' }
      });
      const d = await res.json().catch(() => ({}));
      const ok = res.status === 200;
      console.log(`[${ok ? 'LIVE ✅' : 'DEAD ❌'}] @${a.user} | HTTP ${res.status} | Balance: ₦${(d.game?.money || 0).toLocaleString()}`);
    } catch (e) {
      console.log(`[ERROR ❌] @${a.user} | ${e.message}`);
    }
  }
}

checkAll();
