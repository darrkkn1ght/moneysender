import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const burners = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));
const bigace = accounts.find(a => a.user.toLowerCase() === 'bigola2823');

async function main() {
  const [saveRes, msgRes, partiesRes] = await Promise.all([
    fetch('https://lagoslife.app/api/save', { headers: { cookie: bigace.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/messages?limit=5000', { headers: { cookie: bigace.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/parties?full=1', { headers: { cookie: bigace.cookie, accept: 'application/json' } })
  ]);

  const save = await saveRes.json().catch(() => ({}));
  const msgs = await msgRes.json().catch(() => ({}));
  const parties = await partiesRes.json().catch(() => ({}));

  console.log('BigAce parties.mine:', JSON.stringify(parties.mine, null, 2));
  console.log('BigAce relationships count:', (save.game?.relationships || []).length);
  if (save.game?.relationships?.length) {
    console.log('Sample relationships:', save.game.relationships.slice(0, 10));
  }
  console.log('BigAce paidIds:', save.game?.paidIds);
  console.log('BigAce outbox:', save.game?.outbox);
  console.log('BigAce squads:', save.game?.squads);
  console.log('BigAce family:', save.game?.family);
  console.log('BigAce msgRes threads length with limit=5000:', msgs.threads?.length);

  // Test if BigAce can send money without PIN (send 1000 to danyeko)
  const sendRes = await fetch('https://lagoslife.app/api/send', {
    method: 'POST',
    headers: { cookie: bigace.cookie, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ to: '0579690997144755a973', amount: 1000, note: 'test' })
  });
  console.log('BigAce /api/send test:', sendRes.status, await sendRes.json().catch(() => ({})));
}

main().catch(console.error);

