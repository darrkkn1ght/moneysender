const fs = require('fs');

const CLUB_2_ID = '96d64f52176e4cf1900d'; // Unruly VIP Syndicate
const CLUB_3_ID = 'c94c0bd180c64beb92e3'; // Victoria Island Elite Society

async function recruitForClub(clubId, clubName, candidateAccounts) {
  console.log(`\n======================================================`);
  console.log(`🚀 RECRUITING 100 MEMBERS FOR: "${clubName}" [${clubId}]`);
  console.log(`======================================================`);

  let joinedCount = 0;
  let reachedMax = false;
  let ptr = 0;
  const CONCURRENCY = 10;

  async function worker() {
    while (ptr < candidateAccounts.length && !reachedMax) {
      const acc = candidateAccounts[ptr++];
      if (!acc || !acc.cookie) continue;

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
          console.log(`[${curMembers}/100] @${acc.user} joined ${clubName} ✅`);
          if (curMembers >= 100) {
            reachedMax = true;
            break;
          }
        } else {
          const errData = await res.json().catch(() => ({}));
          if (errData.error && errData.error.toLowerCase().includes('full')) {
            console.log(`Club "${clubName}" is FULL! (100/100 reached)`);
            reachedMax = true;
            break;
          }
        }
      } catch (e) {
        // network skip
      }
      await new Promise(r => setTimeout(r, 70));
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`🏁 Finished recruiting for ${clubName}. Total joined: ${joinedCount}`);
}

async function main() {
  const accounts = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const activeFleet = accounts.filter(a => (a.user || '').toLowerCase() !== 'milespete' && a.cookie);

  console.log(`Total available fleet accounts for recruitment: ${activeFleet.length}`);

  // Batch 1 for Club 2 (accounts 100 to 220)
  const batch1 = activeFleet.slice(100, 230);
  await recruitForClub(CLUB_2_ID, 'Unruly VIP Syndicate', batch1);

  // Batch 2 for Club 3 (accounts 230 to 360)
  const batch2 = activeFleet.slice(230, 360);
  await recruitForClub(CLUB_3_ID, 'Victoria Island Elite Society', batch2);

  // Verify Miles Pete's Clubs status
  const miles = accounts.find(a => (a.user || '').toLowerCase() === 'milespete');
  const verifyRes = await fetch('https://lagoslife.app/api/clubs', {
    headers: { cookie: miles.cookie, accept: 'application/json' }
  });
  const data = await verifyRes.json().catch(() => ({}));

  console.log('\n======================================================');
  console.log('👑 OFFICIAL MILES PETE CLUB EMPIRE STATUS');
  console.log('======================================================');
  (data.mine || []).forEach((c, idx) => {
    console.log(`${idx + 1}. [${c.type.toUpperCase()}] "${c.name}" - ${c.members}/100 Members (Role: ${c.mine.toUpperCase()})`);
  });
}

main().catch(console.error);

