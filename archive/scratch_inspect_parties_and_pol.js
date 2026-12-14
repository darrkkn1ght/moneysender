import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function inspect() {
  const partiesRes = await fetch('https://lagoslife.app/api/parties?full=1', {
    headers: { cookie: miles.cookie, accept: 'application/json' }
  });
  const partiesData = await partiesRes.json();
  fs.writeFileSync('./scratch_parties_full.json', JSON.stringify(partiesData, null, 2));

  const polRes = await fetch('https://lagoslife.app/api/politics?full=1', {
    headers: { cookie: miles.cookie, accept: 'application/json' }
  });
  const polData = await polRes.json();
  fs.writeFileSync('./scratch_politics_full.json', JSON.stringify(polData, null, 2));

  console.log('Parties keys:', Object.keys(partiesData));
  if (partiesData.parties) {
    for (const p of partiesData.parties) {
      console.log(`Party: ${p.name} (${p.acronym}) | Members: ${p.members} | ID: ${p.id}`);
    }
  }
  if (partiesData.elections) {
    console.log('Elections in partiesData:', JSON.stringify(partiesData.elections, null, 2));
  }
}

inspect().catch(console.error);
