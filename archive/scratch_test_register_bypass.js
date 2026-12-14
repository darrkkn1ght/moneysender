async function testRegister() {
  const username = 'testbot_' + Math.floor(Math.random() * 1000000);
  const payloads = [
    { username, password: 'Password123!', name: 'Test Bot', email: `${username}@gmail.com`, adult: true, born: '2000-01-01' },
    { username: username + 'b', password: 'Password123!', name: 'Test Bot', email: `${username}b@gmail.com`, adult: true, born: '2000-01-01', captcha: '' },
    { username: username + 'c', password: 'Password123!', name: 'Test Bot', email: `${username}c@gmail.com`, adult: true, born: '2000-01-01', captcha: 'test' },
    { username: username + 'd', password: 'Password123!', name: 'Test Bot', email: `${username}d@gmail.com`, adult: true, born: '2000-01-01', captcha: null },
  ];

  for (const p of payloads) {
    try {
      const res = await fetch('https://lagoslife.app/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)'
        },
        body: JSON.stringify(p)
      });
      console.log(`Register payload (user: ${p.username}) -> ${res.status}:`, await res.text());
    } catch (e) {
      console.error('Error:', e.message);
    }
  }
}

testRegister();
