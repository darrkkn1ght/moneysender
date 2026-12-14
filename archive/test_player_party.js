import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function testPlayerParty() {
  // 1. Check /api/world
  const wRes = await fetch('https://lagoslife.app/api/world', {
    method: 'POST',
    headers: { cookie: miles.cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ location: 'clubEko' })
  });
  const wData = await wRes.json();
  console.log('World players sample:', JSON.stringify((wData.players || []).slice(0, 3), null, 2));

  // 2. Check /api/players
  const pRes = await fetch('https://lagoslife.app/api/players?q=a', {
    headers: { cookie: miles.cookie, accept: 'application/json' }
  });
  const pData = await pRes.json();
  console.log('Players API sample:', JSON.stringify((pData.players || []).slice(0, 3), null, 2));

  // 3. Test if /api/parties/members exists!
  const mRes = await fetch('https://lagoslife.app/api/parties/members?party=21d732c088c34fee8624', {
    headers: { cookie: miles.cookie, accept: 'application/json' }
  });
  console.log('/api/parties/members status:', mRes.status);
  const mData = await mRes.json().catch(() => ({}));
  console.log('/api/parties/members data:', JSON.stringify(mData, null, 2));

  // 4. Test GET /api/parties?party=21d732c088c34fee8624
  const p1Res = await fetch('https://lagoslife.app/api/parties?party=21d732c088c34fee8624', {
    headers: { cookie: miles.cookie, accept: 'application/json' }
  });
  console.log('/api/parties?party=... status:', p1Res.status);
  const p1Data = await p1Res.json().catch(() => ({}));
  console.log('/api/parties?party=... data keys:', Object.keys(p1Data));
}

testPlayerParty().catch(console.error);
