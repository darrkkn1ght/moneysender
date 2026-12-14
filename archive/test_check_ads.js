import fs from 'node:fs';
const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function testAds() {
  try {
    const res = await fetch('https://lagoslife.app/api/ads', {
      headers: { cookie: miles.cookie, accept: 'application/json' }
    });
    console.log('Ads status:', res.status);
    const d = await res.json().catch(() => ({}));
    console.log('Ads response:', JSON.stringify(d, null, 2));
  } catch (e) {
    console.error('Ads error:', e.message);
  }
}
testAds();
