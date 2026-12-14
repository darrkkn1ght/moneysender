import fs from 'node:fs';
const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const danyeko = accounts.find(a => a.user.toLowerCase() === 'danyeko');

const res = await fetch('https://lagoslife.app/api/auth/me', {
  headers: { cookie: danyeko.cookie, accept: 'application/json' }
});
const data = await res.json();
console.log('Danyeko user profile:', JSON.stringify(data.user, null, 2));
