const fs = require('fs');

async function boostFame() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const postId = '7aaf0785427a457f82fd';
  const fleet = accs.filter(a => a.user !== 'milespete' && a.cookie);

  console.log(`Starting Viral Fame Booster for post ${postId}... Fleet available: ${fleet.length}`);

  const COMMENTS = [
    "The undisputed 001 of Lagos! 🔥👑 Talk and do!",
    "Banana Island belongs to you chief 🥂✨ Pure class!",
    "Chai! Capacity choke ooo 💸🚀",
    "Nobody is on your level honestly! 👑🔥",
    "The real king of nightlife and business! 🍾✨",
    "Steeze on 10,000,000% 🥂",
    "Money speaking fluent English here! 💰💸",
    "Big boss doings only! No cap 🧢❌",
    "Pressure ti wa! The whole city is shaking 🔥",
    "Top 1 certified. Let them know! 🦁",
    "Omo see luxury doings! Pure excellence 💎",
    "Levels pass levels! We stand with you 🥂👑",
    "Verified billionaire behavior! 💸✨",
    "Who get Lagos? Na Miles Pete get am! 🚀🔥",
    "Everything clean, everything top tier! 🥂",
    "Grace and steeze combined! 👑🍾",
    "Respect the movement! Only one Miles 🦁",
    "Lagos Gist has a new king today! 🔥✨",
    "Odogwu himself! Show them how it's done 💰",
    "Billionaire status confirmed! 💸🥂"
  ];

  // 1. Likes Blitz (Target 90 likes)
  const likers = fleet.slice(0, 95);
  let likeCount = 0;
  console.log(`\n🚀 Phase 1: Deploying ${likers.length} Likes...`);
  for (let i = 0; i < likers.length; i++) {
    const acc = likers[i];
    try {
      const res = await fetch('https://lagoslife.app/api/gist', {
        method: 'POST',
        headers: {
          cookie: acc.cookie,
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0',
          accept: 'application/json'
        },
        body: JSON.stringify({ action: 'like', id: postId, on: true })
      });
      if (res.ok) likeCount++;
      process.stdout.write(`\r❤️ Likes: ${likeCount}/${likers.length}`);
    } catch {}
    await new Promise(r => setTimeout(r, 60));
  }
  console.log(`\n✅ Likes complete: ${likeCount}`);

  // 2. Comments Blitz (Target 20 comments)
  const commenters = fleet.slice(95, 120);
  let commentCount = 0;
  console.log(`\n💬 Phase 2: Deploying ${commenters.length} Hype Comments...`);
  for (let i = 0; i < commenters.length; i++) {
    const acc = commenters[i];
    const text = COMMENTS[i % COMMENTS.length];
    try {
      const res = await fetch('https://lagoslife.app/api/gist', {
        method: 'POST',
        headers: {
          cookie: acc.cookie,
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0',
          accept: 'application/json'
        },
        body: JSON.stringify({ action: 'comment', id: postId, text })
      });
      if (res.ok) {
        commentCount++;
        process.stdout.write(`\r💬 Comments: ${commentCount}/${commenters.length} (Latest from @${acc.user})`);
      }
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  console.log(`\n✅ Comments complete: ${commentCount}`);

  // 3. Regists Blitz (Target 20 reposts)
  const registers = fleet.slice(120, 145);
  let registCount = 0;
  console.log(`\n🔄 Phase 3: Deploying ${registers.length} Regists (Reposts)...`);
  for (let i = 0; i < registers.length; i++) {
    const acc = registers[i];
    try {
      const res = await fetch('https://lagoslife.app/api/gist', {
        method: 'POST',
        headers: {
          cookie: acc.cookie,
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0',
          accept: 'application/json'
        },
        body: JSON.stringify({ action: 'regist', id: postId, on: true })
      });
      if (res.ok) registCount++;
      process.stdout.write(`\r🔄 Regists: ${registCount}/${registers.length}`);
    } catch {}
    await new Promise(r => setTimeout(r, 80));
  }
  console.log(`\n✅ Regists complete: ${registCount}`);

  console.log('\n🎉 ALL PHASES COMPLETED! Verifying post metrics...');
  const checkRes = await fetch(`https://lagoslife.app/api/gist?post=${encodeURIComponent(postId)}`, {
    headers: { cookie: fleet[0].cookie, 'user-agent': 'Mozilla/5.0' }
  });
  const checkData = await checkRes.json();
  console.log('Post metrics now:', {
    likes: checkData.post?.likes,
    comments: checkData.post?.comments,
    regists: checkData.post?.regists
  });
}

boostFame().catch(console.error);

