import fs from 'node:fs';

const burners = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));
const b1 = burners[0];

async function testLeave() {
  console.log('Testing op: leave with dylanmos...');
  const res = await fetch('https://lagoslife.app/api/parties', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie: b1.cookie
    },
    body: JSON.stringify({ op: 'leave' })
  });
  console.log('Leave response:', res.status, await res.text());
}

testLeave();
