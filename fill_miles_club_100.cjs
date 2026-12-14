const fs = require('fs');

async function fillClub() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const clubId = '2fc7449476084338a3d6'; // Lagos Business Circle
  console.log(`Starting fleet recruitment for Miles Pete's club (ID: ${clubId})...`);

  // Target 98 accounts
  const candidates = accs.filter(a => (a.user || '').toLowerCase() !== 'milespete' && a.cookie).slice(0, 110);
  let joinedCount = 0;
  let reachedMax = false;

  const CONCURRENCY = 10;
  let ptr = 0;

  async function worker() {
    while (ptr < candidates.length && !reachedMax) {
      const acc = candidates[ptr++];
      try {
        const res = await fetch('https://lagoslife.app/api/clubs', {
          method: 'POST',
          headers: {
            cookie: acc.cookie,
            'content-type': 'application/json',
            accept: 'application/json',
            'user-agent': 'Mozilla/5.0'
          },
          body: JSON.stringify({ action: 'join', id: clubId })
        });

        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          joinedCount++;
          const curMembers = data.club?.members || joinedCount + 1;
          console.log(`[${curMembers}/100] @${acc.user} joined Lagos Business Circle ✅`);
          if (curMembers >= 100) {
            reachedMax = true;
            break;
          }
        } else {
          const errData = await res.json().catch(() => ({}));
          if (errData.error && errData.error.toLowerCase().includes('full')) {
            console.log('Club is full! (100/100 max reached)');
            reachedMax = true;
            break;
          }
        }
      } catch (e) {
        // network skip
      }
      await new Promise(r => setTimeout(r, 80));
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`\n🎉 Fleet Recruitment Complete! Joined: ${joinedCount}`);
}

fillClub().catch(console.error);

