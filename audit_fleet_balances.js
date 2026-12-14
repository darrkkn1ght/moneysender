import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const burners = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));

async function auditFleet() {
  console.log('==============================================');
  console.log('📊 FLEET & BURNER BALANCE AUDIT');
  console.log('==============================================');

  const all = [];
  for (const b of burners) all.push({ user: b.user, name: b.name, cookie: b.cookie, isBurner: true });
  for (const a of accounts) {
    if (a.user.toLowerCase() !== 'kvngdre') {
      all.push({ user: a.user, name: a.name, cookie: a.cookie, isBurner: false });
    }
  }

  const results = [];
  for (const acc of all) {
    try {
      const res = await fetch('https://lagoslife.app/api/save', {
        headers: { cookie: acc.cookie, accept: 'application/json' }
      });
      if (res.ok) {
        const d = await res.json();
        const money = d.game?.money ?? 0;
        const moneyB = (money / 1_000_000_000).toFixed(2);
        const moneyT = (money / 1_000_000_000_000).toFixed(3);
        console.log(`[@${acc.user}] ₦${moneyB}B (₦${moneyT}T)`);
        results.push({ user: acc.user, uid: d.game?.owner?.id || d.game?.sim?.id, money, moneyB, moneyT, cookie: acc.cookie });
      } else {
        console.log(`[@${acc.user}] Status: ${res.status}`);
      }
    } catch (e) {
      console.log(`[@${acc.user}] Error: ${e.message}`);
    }
  }

  // Also check Kvngdre
  const dre = accounts.find(a => a.user.toLowerCase() === 'kvngdre');
  if (dre) {
    try {
      const dRes = await fetch('https://lagoslife.app/api/save', {
        headers: { cookie: dre.cookie, accept: 'application/json' }
      });
      if (dRes.ok) {
        const dData = await dRes.json();
        const money = dData.game?.money ?? 0;
        const now = Date.now();
        const diffMin = Math.round((now - (dData.updatedAt || now)) / 60000);
        console.log('----------------------------------------------');
        console.log(`👑 [KVNGDRE] Money: ₦${(money/1e12).toFixed(3)}T | Updated: ${diffMin} min ago (${new Date(dData.updatedAt).toLocaleTimeString()})`);
      }
    } catch {}
  }

  fs.writeFileSync('./scratch_fleet_balances.json', JSON.stringify(results, null, 2));
}

auditFleet().catch(console.error);
