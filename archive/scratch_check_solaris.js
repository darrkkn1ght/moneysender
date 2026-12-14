import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function checkSolaris() {
  const res = await fetch('https://lagoslife.app/api/players?q=solaris', {
    headers: {
      cookie: miles.cookie,
      accept: 'application/json'
    }
  });
  const data = await res.json().catch(() => ({}));
  console.log('Players found for "solaris":', (data.players || []).length);
  for (const p of (data.players || []).slice(0, 10)) {
    console.log(`- @${p.username} (${p.name}) ID: ${p.id} level: ${p.level}`);
  }
}

checkSolaris();
