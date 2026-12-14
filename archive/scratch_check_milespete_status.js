import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function testMiles() {
  console.log('=== Checking Milespete Status ===');
  console.log('UID:', miles.uid);

  // 1. Check Session & Balance
  try {
    const resSave = await fetch('https://lagoslife.app/api/save', {
      headers: {
        cookie: miles.cookie,
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0'
      }
    });
    const saveData = await resSave.json().catch(() => ({}));
    const money = saveData.game?.money ?? saveData.snap?.cash ?? saveData.cash ?? 0;
    console.log(`Save status: ${resSave.status} | Liquid Balance: ₦${(money / 1e12).toFixed(3)}T (₦${money.toLocaleString()})`);
  } catch (e) {
    console.log('Save error:', e.message);
  }

  // 2. Check Auth / Profile
  try {
    const resMe = await fetch('https://lagoslife.app/api/auth/me', {
      headers: {
        cookie: miles.cookie,
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0'
      }
    });
    const meData = await resMe.json().catch(() => ({}));
    console.log(`Auth/me status: ${resMe.status}`);
    console.log('Auth user:', meData?.username || meData?.user?.username, '| 2FA:', meData?.twoFactor || meData?.has2fa || meData?.user?.twoFactor);
  } catch (e) {
    console.log('Auth/me error:', e.message);
  }

  // 3. Test Transfer Attempt to see exact challenge/response
  try {
    const resSend = await fetch('https://lagoslife.app/api/send', {
      method: 'POST',
      headers: {
        cookie: miles.cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'idempotency-key': 'test-diag-' + Date.now(),
        'user-agent': 'Mozilla/5.0'
      },
      body: JSON.stringify({
        to: '0579690997144755a973', // danyeko
        amount: 100
      })
    });
    const sendData = await resSend.json().catch(() => ({}));
    console.log(`Send status: ${resSend.status}`);
    console.log('Send response:', JSON.stringify(sendData));
  } catch (e) {
    console.log('Send error:', e.message);
  }
}

testMiles();
