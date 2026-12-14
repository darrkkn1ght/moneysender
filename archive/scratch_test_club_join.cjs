const fs = require('fs');

async function testJoin() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const testGuest = accs.find(a => (a.user || '').toLowerCase() === 'precious_ibrahim');
  const clubId = '2fc7449476084338a3d6'; // Lagos Business Circle

  console.log('Testing join with:', testGuest.user);
  const res = await fetch('https://lagoslife.app/api/clubs', {
    method: 'POST',
    headers: {
      cookie: testGuest.cookie,
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0'
    },
    body: JSON.stringify({ action: 'join', id: clubId })
  });

  console.log('Join status:', res.status);
  const data = await res.json().catch(() => ({}));
  console.log('Join response:', data);
}

testJoin().catch(console.error);

