import fs from 'node:fs';

async function testVectors() {
  console.log('--- Testing /api/parties vectors ---');
  
  // 1. Unauthenticated POST
  try {
    const res1 = await fetch('https://lagoslife.app/api/parties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'join', party: 'b80b966fbd6d4e81a6e1' })
    });
    console.log('Unauth join status:', res1.status, await res1.text());
  } catch (e) {
    console.error('Test 1 error:', e.message);
  }

  // 2. Load an account that has a cookie
  const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
  const testAcc = accounts.find(a => a.user.toLowerCase() === 'blaqdiamond') || accounts[0];

  // 3. Test extra parameters in op: join
  const testPayloads = [
    { op: 'join', party: 'b80b966fbd6d4e81a6e1', members: ['0579690997144755a973'] },
    { op: 'join', party: 'b80b966fbd6d4e81a6e1', target: '0579690997144755a973' },
    { op: 'join', party: 'b80b966fbd6d4e81a6e1', userId: '0579690997144755a973' },
    { op: 'join', party: 'b80b966fbd6d4e81a6e1', user: '0579690997144755a973' },
    { op: 'add_member', party: 'b80b966fbd6d4e81a6e1', user: '0579690997144755a973' },
    { op: 'invite', party: 'b80b966fbd6d4e81a6e1', user: '0579690997144755a973' },
  ];

  for (const p of testPayloads) {
    try {
      const res = await fetch('https://lagoslife.app/api/parties', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: testAcc.cookie
        },
        body: JSON.stringify(p)
      });
      console.log(`Payload ${JSON.stringify(p)} -> ${res.status}:`, await res.text());
    } catch (e) {
      console.error('Payload error:', e.message);
    }
  }
}

testVectors();
