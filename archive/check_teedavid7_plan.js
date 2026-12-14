import fs from 'node:fs';

async function check() {
  const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
  const burners = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));
  
  const miles = accounts.find(a => a.user === 'milespete');
  
  console.log('Resolving teedavid7...');
  const resTarget = await fetch('https://lagoslife.app/api/players?q=teedavid7', {
    headers: { 'cookie': miles.cookie, 'accept': 'application/json', 'user-agent': 'Mozilla/5.0' }
  });
  const targetData = await resTarget.json();
  console.log('Target Search Result:', JSON.stringify(targetData, null, 2));

  console.log('\n--- MAIN ACCOUNTS (excluding Kvngdre) ---');
  for (const acc of accounts) {
    if (acc.user.toLowerCase() === 'kvngdre') continue;
    try {
      const res = await fetch('https://lagoslife.app/api/save', {
        headers: { 'cookie': acc.cookie, 'accept': 'application/json', 'user-agent': 'Mozilla/5.0' }
      });
      const data = await res.json().catch(() => ({}));
      const money = data.game?.money ?? data.snap?.cash ?? data.cash ?? 0;
      console.log(`[${acc.user}] Money: ₦${money.toLocaleString()} (${(money/1e12).toFixed(3)}T) | Status: ${res.status}`);
    } catch (e) {
      console.log(`[${acc.user}] Error: ${e.message}`);
    }
  }

  console.log('\n--- BURNER ACCOUNTS ---');
  for (const b of burners) {
    try {
      const res = await fetch('https://lagoslife.app/api/save', {
        headers: { 'cookie': b.cookie, 'accept': 'application/json', 'user-agent': 'Mozilla/5.0' }
      });
      const data = await res.json().catch(() => ({}));
      const money = data.game?.money ?? data.snap?.cash ?? data.cash ?? 0;
      console.log(`[${b.user}] Money: ₦${money.toLocaleString()} (${(money/1e12).toFixed(3)}T) | Status: ${res.status}`);
    } catch (e) {
      console.log(`[${b.user}] Error: ${e.message}`);
    }
  }
}

check();
