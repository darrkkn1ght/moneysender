import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const dre = accounts.find(a => a.user.toLowerCase() === 'kvngdre');

async function checkPin() {
  const res = await fetch('https://lagoslife.app/api/send-pin', {
    headers: {
      cookie: dre.cookie,
      accept: 'application/json'
    }
  });
  console.log('Send-pin status:', res.status, await res.text());
}

checkPin();
