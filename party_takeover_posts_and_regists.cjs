const fs = require('fs');

async function main() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const mainPostId = 'c540e666b15e414fa679';
  const fleet = accs.filter(a => a.user !== 'milespete' && a.cookie);

  console.log('🔥 INITIATING TOTAL CITY TAKEOVER: REGISTS + VIRAL FLEET POSTS');

  // -------------------------------------------------------------
  // PHASE 1: 300 REGISTS (REPOSTS) on @milespete's Announcement
  // -------------------------------------------------------------
  console.log('\n🔄 Phase 1: Deploying 300 Regists to @milespete post...');
  const registers = fleet.slice(0, 300);
  let registSuccess = 0;
  const CONCURRENCY_REGIST = 30;
  let rPtr = 0;

  async function registWorker() {
    while (rPtr < registers.length) {
      const acc = registers[rPtr++];
      try {
        const res = await fetch('https://lagoslife.app/api/gist', {
          method: 'POST',
          headers: {
            cookie: acc.cookie,
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0',
            accept: 'application/json'
          },
          body: JSON.stringify({ action: 'regist', id: mainPostId, on: true }),
          signal: AbortSignal.timeout(5000)
        });
        if (res.ok) registSuccess++;
      } catch {}
      if (registSuccess % 25 === 0) {
        process.stdout.write(`\r🔄 Regists Deployed: ${registSuccess} / ${registers.length}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY_REGIST }, () => registWorker()));
  console.log(`\n✅ Regists Complete: ${registSuccess} accounts reposted @milespete!`);

  // -------------------------------------------------------------
  // PHASE 2: 50 NEW VIRAL POSTS ACROSS THE FLEET
  // -------------------------------------------------------------
  console.log('\n📢 Phase 2: Deploying 50 Unique Gist Posts about the Party...');
  const POST_TEMPLATES = [
    "Who else is heading to Banana Island right now?? @milespete's house is the only place to be tonight! 🥂🌴 #MilesPeteUnwind [[event:wutcxhc6]]",
    "Banana Island choke tonight wallahi! 001 @milespete opening the doors for everyone 🍾✨ Pull up: [[event:wutcxhc6]]",
    "Omo see steeze and luxury doings! Heading to @milespete's penthouse right now 💎🔥 #MilesPeteUnwind",
    "If you're not in Banana Island tonight where are you even at? 😂🥂 @milespete on 1000% energy! [[event:wutcxhc6]]",
    "Certified Lagosian night! The Unwind party with @milespete is legendary already 💸🌴 #MilesPeteUnwind",
    "Nothing but pure respect for the boss @milespete! Big moves tonight in Banana Island 🥂👑 [[event:wutcxhc6]]",
    "Lagos is active tonight! Who got the invite to @milespete's crib? See you guys there! 🍾🎉 #MilesPeteUnwind",
    "Banana Island on total lock tonight! Pure billionaire behavior from @milespete 🦁✨ [[event:wutcxhc6]]",
    "The energy tonight is crazy! Nobody hosts like @milespete in this city honestly 🔥🌴 #MilesPeteUnwind",
    "We outside till daybreak! @milespete penthouse is packed and vibing 🥂🍾 [[event:wutcxhc6]]"
  ];

  const posters = fleet.slice(300, 350);
  const createdPostIds = [];
  let postCount = 0;

  for (let i = 0; i < posters.length; i++) {
    const poster = posters[i];
    const text = POST_TEMPLATES[i % POST_TEMPLATES.length];

    try {
      const res = await fetch('https://lagoslife.app/api/gist', {
        method: 'POST',
        headers: {
          cookie: poster.cookie,
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0',
          accept: 'application/json'
        },
        body: JSON.stringify({ action: 'post', text, chip: null }),
        signal: AbortSignal.timeout(5000)
      });

      if (res.ok) {
        const d = await res.json().catch(() => ({}));
        const pid = d.post?.id || d.id;
        if (pid) createdPostIds.push(pid);
        postCount++;
        process.stdout.write(`\r📢 Posts Published: ${postCount} / ${posters.length} (Latest: @${poster.user})`);
      }
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  console.log(`\n✅ Published ${postCount} new party posts!`);

  // -------------------------------------------------------------
  // PHASE 3: BOOST ALL 50 POSTS WITH LIKES (INSTANT TRENDING)
  // -------------------------------------------------------------
  console.log('\n❤️ Phase 3: Boosting all 50 new posts with fleet likes...');
  const likers = fleet.slice(350, 450);
  let boostLikes = 0;

  for (const pid of createdPostIds) {
    const miniBatch = likers.slice(0, 20); // 20 likes per post
    for (const lk of miniBatch) {
      try {
        await fetch('https://lagoslife.app/api/gist', {
          method: 'POST',
          headers: {
            cookie: lk.cookie,
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0',
            accept: 'application/json'
          },
          body: JSON.stringify({ action: 'like', id: pid, on: true }),
          signal: AbortSignal.timeout(3000)
        });
        boostLikes++;
      } catch {}
    }
  }
  console.log(`✅ Distributed ${boostLikes} likes across all 50 party posts!`);

  console.log('\n🎉 FULL CITY TAKEOVER COMPLETE! Lagos Gist feed is 100% occupied by @milespete!');
}

main().catch(console.error);

