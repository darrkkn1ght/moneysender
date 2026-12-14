import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const bigace = accounts.find(a => a.user.toLowerCase() === 'bigola2823');

async function main() {
  const [saveRes, msgRes, squadRes] = await Promise.all([
    fetch('https://lagoslife.app/api/save', { headers: { cookie: bigace.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/messages', { headers: { cookie: bigace.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/squads', { headers: { cookie: bigace.cookie, accept: 'application/json' } }).catch(() => null)
  ]);

  const save = await saveRes.json().catch(() => ({}));
  const msgs = await msgRes.json().catch(() => ({}));
  const squadsData = squadRes && squadRes.ok ? await squadRes.json().catch(() => ({})) : null;

  console.log('relationships type:', typeof save.game?.relationships, Object.keys(save.game?.relationships || {}).length);
  console.log('relationships keys sample:', Object.keys(save.game?.relationships || {}).slice(0, 20));
  console.log('romance keys:', Object.keys(save.game?.romance || {}));
  console.log('family keys & counts:', {
    received: save.game?.family?.received?.length,
    sent: save.game?.family?.sent?.length,
    baes: Object.keys(save.game?.family?.baes || {}),
    paid: Object.keys(save.game?.family?.paid || {})
  });
  console.log('squadsData:', JSON.stringify(squadsData, null, 2)?.slice(0, 1000));
}

main().catch(console.error);

