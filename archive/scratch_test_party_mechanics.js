import fs from 'node:fs';

const burners = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));
const b1 = burners[0];

async function testPartyMechanics() {
  console.log(`Checking party status for ${b1.user}...`);
  const res = await fetch('https://lagoslife.app/api/parties?full=1', {
    headers: {
      cookie: b1.cookie,
      accept: 'application/json'
    }
  });
  const data = await res.json().catch(() => ({}));
  console.log('Parties me:', JSON.stringify(data.me, null, 2));
}

testPartyMechanics();
