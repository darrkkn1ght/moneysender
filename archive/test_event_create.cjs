const fs = require('fs');

async function testEventCreate() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const miles = accs.find(a => a.user === 'milespete');

  // Let's create an event starting in 10 minutes or 1 hour
  // startsAt in Lagos is typically UTC+1
  const startsAt = Date.now() + 3600 * 1000; // 1 hour from now

  const payload = {
    action: 'create',
    kind: 'reception',
    title: 'Miles Pete VIP Rooftop Celebration',
    startsAt: startsAt,
    place: 'home',
    cover: 'gold',
    dress: 'white',
    souvenir: 'bag'
  };

  console.log('Sending event create payload:', payload);
  const res = await fetch('https://lagoslife.app/api/events', {
    method: 'POST',
    headers: {
      cookie: miles.cookie,
      'content-type': 'application/json',
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      accept: 'application/json'
    },
    body: JSON.stringify(payload)
  });

  console.log('Response status:', res.status);
  const data = await res.json().catch(() => ({}));
  console.log('Response data:', JSON.stringify(data, null, 2));
}

testEventCreate().catch(console.error);

