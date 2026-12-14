const fs = require('fs');

async function testCreate() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const danyeko = accs.find(a => (a.user || '').toLowerCase() === 'danyeko');

  console.log('Testing create club with @danyeko...');
  const res = await fetch('https://lagoslife.app/api/clubs', {
    method: 'POST',
    headers: {
      cookie: danyeko.cookie,
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0'
    },
    body: JSON.stringify({
      action: 'create',
      type: 'business',
      name: 'Unruly Billionaires Club',
      about: 'Exclusive syndicate for elite power players in Lagos. 🥂👑',
      city: 'lagos',
      open: true
    })
  });

  console.log('Create status:', res.status);
  const data = await res.json().catch(() => ({}));
  console.log('Create response:', data);
}

testCreate().catch(console.error);

