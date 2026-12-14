import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user === 'milespete');
const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));

const headers = {
  cookie: miles.cookie,
  accept: 'application/json',
  'user-agent': 'Mozilla/5.0'
};

async function main() {
  console.log('=== Checking Party Attendees for MilesPete (UID:', miles.uid, ') ===\n');

  // 1. Check /api/homes/:uid
  try {
    const homeRes = await fetch('https://lagoslife.app/api/homes/' + miles.uid, { headers });
    const homeData = await homeRes.json();
    console.log('1. Homes Endpoint Status:', homeRes.status);
    console.log('   Guests array:', homeData.guests || homeData.occupants || homeData.visitors || 'none');
    if (homeData.guests?.length) {
      console.log('   Full home data:', JSON.stringify(homeData, null, 2));
    }
  } catch (e) {
    console.error('   Homes error:', e.message);
  }

  // 2. Check /api/room?host=:uid&since=0
  try {
    const roomRes = await fetch('https://lagoslife.app/api/room?host=' + miles.uid + '&since=0', { headers });
    const roomData = await roomRes.json();
    console.log('\n2. Room Endpoint Status:', roomRes.status);
    const msgs = roomData.messages || [];
    console.log('   Total messages in room:', msgs.length);

    const activeInRoom = new Map();
    for (const m of msgs) {
      if (m.from && !fleetUids.has(m.from)) {
        activeInRoom.set(m.from, {
          uid: m.from,
          username: m.username || m.user || '',
          lastMsg: m.text || m.body || '',
          at: m.at,
          timeStr: m.at ? new Date(m.at).toLocaleTimeString() : ''
        });
      }
    }

    console.log(`   Unique non-fleet players who spoke in room: ${activeInRoom.size}`);
    const sorted = [...activeInRoom.values()].sort((a, b) => (b.at || 0) - (a.at || 0));
    for (const p of sorted) {
      console.log(`   - @${p.username} (${p.uid}) [${p.timeStr}]: "${p.lastMsg}"`);
    }
  } catch (e) {
    console.error('   Room error:', e.message);
  }

  // 3. Check /api/party or /api/parties
  try {
    const pRes = await fetch('https://lagoslife.app/api/party', { headers });
    console.log('\n3. /api/party Status:', pRes.status);
    const pData = await pRes.json().catch(() => ({}));
    console.log('   Party data:', JSON.stringify(pData, null, 2));
  } catch (e) {
    console.error('   Party error:', e.message);
  }
}

main();
