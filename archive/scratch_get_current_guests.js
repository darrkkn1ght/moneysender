import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user === 'milespete' || a.id === 'acc_1');

async function main() {
  const roomRes = await fetch(`https://lagoslife.app/api/room?host=${miles.uid}&since=0`, {
    headers: { cookie: miles.cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
  });
  const data = await roomRes.json();
  const occupants = new Map();

  (data.messages || []).forEach(m => {
    if (m.from && m.from !== miles.uid) {
      occupants.set(m.from, { uid: m.from, username: m.username || 'unknown', lastMsg: m.text, at: m.at });
    }
  });

  const sprayRes = await fetch(`https://lagoslife.app/api/spray/party?host=${miles.uid}`, {
    headers: { cookie: miles.cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
  });
  if (sprayRes.ok) {
    const sData = await sprayRes.json();
    (sData.recent || []).forEach(s => {
      if (s.from && s.from !== miles.uid) occupants.set(s.from, { uid: s.from, username: s.fromName || 'unknown' });
      if (s.to && s.to !== miles.uid) occupants.set(s.to, { uid: s.to, username: s.toName || 'unknown' });
    });
  }

  console.log(`TOTAL CURRENT GUESTS IN HOUSE: ${occupants.size}`);
  Array.from(occupants.values()).forEach((o, i) => {
    console.log(`${i + 1}. @${o.username} (${o.uid}) - Last: "${o.lastMsg || 'active'}"`);
  });

  fs.writeFileSync('current_house_guests.json', JSON.stringify(Array.from(occupants.values()), null, 2));
}

main().catch(console.error);

