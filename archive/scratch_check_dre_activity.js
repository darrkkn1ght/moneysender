import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const dre = accounts.find(a => a.user.toLowerCase() === 'kvngdre');
const danyeko = accounts.find(a => a.user.toLowerCase() === 'danyeko');

async function checkDre() {
  console.log('--- CHECKING KVNGDRE ACTIVITY ---');
  if (!dre) {
    console.log('Kvngdre not found in accounts');
    return;
  }

  // 1. Check /api/save
  const saveRes = await fetch('https://lagoslife.app/api/save', {
    headers: { cookie: dre.cookie, accept: 'application/json' }
  });
  console.log('/api/save status:', saveRes.status);
  const saveData = await saveRes.json().catch(() => ({}));
  
  const updatedAt = saveData.updatedAt;
  const now = Date.now();
  const diffMinutes = updatedAt ? Math.round((now - updatedAt) / (60 * 1000)) : null;

  console.log('Kvngdre money:', saveData.game?.money);
  console.log('Kvngdre updatedAt:', updatedAt, `(${new Date(updatedAt).toLocaleString()})`);
  console.log('Minutes since updatedAt:', diffMinutes);

  // 2. Check /api/messages
  const msgRes = await fetch('https://lagoslife.app/api/messages', {
    headers: { cookie: dre.cookie, accept: 'application/json' }
  });
  const msgData = await msgRes.json().catch(() => ({}));
  const threads = msgData.threads || [];
  let latestMsgAt = 0;
  for (const t of threads) {
    if (t.updatedAt && t.updatedAt > latestMsgAt) latestMsgAt = t.updatedAt;
  }
  const msgDiffMinutes = latestMsgAt ? Math.round((now - latestMsgAt) / (60 * 1000)) : null;
  console.log('Latest message at:', latestMsgAt ? new Date(latestMsgAt).toLocaleString() : 'none', `(${msgDiffMinutes} min ago)`);

  fs.writeFileSync('./scratch_dre_status.json', JSON.stringify({
    now,
    updatedAt,
    diffMinutes,
    money: saveData.game?.money,
    latestMsgAt,
    msgDiffMinutes
  }, null, 2));
}

checkDre().catch(console.error);
