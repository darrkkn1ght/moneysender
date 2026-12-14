import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const bigace = accounts.find(a => a.user.toLowerCase() === 'bigola2823');

async function main() {
  const res = await fetch('https://lagoslife.app/api/squads', {
    headers: { cookie: bigace.cookie, accept: 'application/json' }
  });
  const data = await res.json();
  console.log('BigAce Squads count:', data.squads?.length);
  for (const sq of (data.squads || [])) {
    console.log({
      id: sq.id,
      name: sq.name,
      emoji: sq.emoji,
      owner: sq.owner,
      status: sq.status,
      membersCount: sq.members?.length,
      keys: Object.keys(sq)
    });
  }
  fs.writeFileSync('./scratch_bigace_squads.json', JSON.stringify(data, null, 2));
}

main().catch(console.error);

