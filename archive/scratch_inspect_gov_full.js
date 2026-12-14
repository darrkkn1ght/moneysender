import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function inspectGov() {
  const res = await fetch('https://lagoslife.app/api/gov?full=1', {
    headers: { cookie: miles.cookie, accept: 'application/json' }
  });
  const data = await res.json().catch(() => ({}));
  console.log('Gov full:', JSON.stringify(data, null, 2));
}

inspectGov();
