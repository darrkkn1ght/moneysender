import fs from 'node:fs';

const accountsRaw = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const burnersRaw = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));

const senders = [];
for (const b of burnersRaw) {
  if (b.status === 'LIVE' && b.cookie) {
    senders.push({ name: b.name || b.user, user: b.user, uid: b.uid, cookie: b.cookie });
  }
}

const allowedFleet = ['princedavid', 'danyeko', 'kuronox', 'rezeeeee', 'mr_who', 'blaqdiamond', 'blaqsebastian'];
for (const acc of accountsRaw) {
  const userLow = acc.user.toLowerCase();
  if (userLow === 'milespete' || userLow === 'kvngdre') continue;
  if (allowedFleet.includes(userLow) && acc.cookie) {
    senders.push({ name: acc.name, user: acc.user, uid: acc.uid, cookie: acc.cookie, pin: acc.pin });
  }
}

console.log(`Checking ${senders.length} sender accounts...`);

for (const s of senders) {
  try {
    const res = await fetch('https://lagoslife.app/api/auth/me', {
      headers: { cookie: s.cookie, accept: 'application/json' }
    });
    if (res.ok) {
      const data = await res.json();
      console.log(`✅ [${s.user}] OK! Username: @${data.user?.username || s.user} | Balance: ₦${(data.user?.bank || 0).toLocaleString()}`);
    } else {
      console.log(`❌ [${s.user}] Failed HTTP ${res.status}`);
    }
  } catch (e) {
    console.log(`⚠️ [${s.user}] Error: ${e.message}`);
  }
}
