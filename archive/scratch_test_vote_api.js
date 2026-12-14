import fs from 'node:fs';

const burners = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));
const LLDC_ID = 'b80b966fbd6d4e81a6e1';

async function main() {
  const b1 = burners[0];
  const r = await fetch('https://lagoslife.app/api/parties', {
    method: 'POST',
    headers: { cookie: b1.cookie, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ op: 'vote', id: '7837a00e02014050aa04', party: LLDC_ID })
  });
  const d = await r.json().catch(() => ({}));
  console.log('Result:', r.status, JSON.stringify(d));
}

main().catch(console.error);
