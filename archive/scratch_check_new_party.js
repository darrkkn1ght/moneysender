import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function checkParties() {
  const res = await fetch('https://lagoslife.app/api/parties?full=1', {
    headers: { cookie: miles.cookie, accept: 'application/json' }
  });
  const data = await res.json();
  console.log('=== PARTIES LIVE LIST ===');
  for (const p of (data.parties || [])) {
    console.log(`[${p.acronym}] "${p.name}" | Members: ${p.members} | ID: ${p.id} | FormedAt: ${p.formedAt}`);
  }
  fs.writeFileSync('./scratch_parties_new.json', JSON.stringify(data, null, 2));
}

checkParties().catch(console.error);
