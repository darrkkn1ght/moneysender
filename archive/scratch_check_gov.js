import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function checkGov() {
  const res = await fetch('https://lagoslife.app/api/gov?full=1', {
    headers: { cookie: miles.cookie, accept: 'application/json' }
  });
  const data = await res.json();
  console.log('Governor:', data.governor);
  console.log('Term:', data.term);
  console.log('Election candidates:', data.election?.candidates);
  console.log('Can run:', data.election?.canRun);
  console.log('Paused:', data.election?.paused);
  fs.writeFileSync('./scratch_gov_full.json', JSON.stringify(data, null, 2));
}

checkGov().catch(console.error);
