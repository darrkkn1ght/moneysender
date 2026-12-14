import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function checkMilesPin() {
  const res = await fetch('https://lagoslife.app/api/send-pin', {
    headers: {
      cookie: miles.cookie,
      accept: 'application/json'
    }
  });
  console.log('Miles send-pin status:', res.status, await res.text());
}

checkMilesPin();
